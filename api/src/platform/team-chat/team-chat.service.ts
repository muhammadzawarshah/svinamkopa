import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OrganizationEntity, PlatformUserEntity } from '../entities';
import type { PlatformPrincipal } from '../auth/platform-user.decorator';
import { PlatformRole, TenantStatus } from '../platform.enums';
import { TeamTaskEntity } from './team-task.entity';
import { CreateTeamTaskDto, SendTeamMessageDto } from './team-chat.dto';
import { TeamMessageEntity } from './team-message.entity';

@Injectable()
export class TeamChatService {
  constructor(
    @InjectRepository(TeamTaskEntity) private readonly tasks: Repository<TeamTaskEntity>,
    @InjectRepository(TeamMessageEntity) private readonly messages: Repository<TeamMessageEntity>,
    @InjectRepository(OrganizationEntity) private readonly organizations: Repository<OrganizationEntity>,
    @InjectRepository(PlatformUserEntity) private readonly users: Repository<PlatformUserEntity>,
  ) {}

  private async actor(user: PlatformPrincipal) {
    if (!user.organizationId || ![PlatformRole.OrganizerOwner, PlatformRole.OrganizerStaff].includes(user.role)) {
      throw new ForbiddenException('Team messages are only available to organizers and their team');
    }
    const [organization, actor] = await Promise.all([
      this.organizations.findOneBy({ id: user.organizationId }),
      this.users.findOneBy({ id: user.id, organizationId: user.organizationId, active: true }),
    ]);
    if (!organization || organization.status !== TenantStatus.Active || !actor ||
      ![PlatformRole.OrganizerOwner, PlatformRole.OrganizerStaff].includes(actor.role) ||
      (actor.role === PlatformRole.OrganizerOwner && organization.ownerUserId !== actor.id)) {
      throw new ForbiddenException('Your team messaging access is no longer available');
    }
    return { organization, actor };
  }

  private async conversation(user: PlatformPrincipal, peerId: string) {
    const { organization, actor } = await this.actor(user);
    const peer = await this.users.findOneBy({ id: peerId, organizationId: organization.id, active: true });
    const allowed = peer && peer.id !== actor.id && (
      (actor.role === PlatformRole.OrganizerOwner && peer.role === PlatformRole.OrganizerStaff) ||
      (actor.role === PlatformRole.OrganizerStaff && peer.id === organization.ownerUserId && peer.role === PlatformRole.OrganizerOwner)
    );
    if (!allowed) throw new NotFoundException('This conversation is not available');
    return { organization, actor, peer: peer! };
  }

  private thread(organizationId: string, actorId: string, peerId: string) {
    return this.messages.createQueryBuilder('m')
      .where('m.organizationId = :organizationId', { organizationId })
      .andWhere('((m.senderId = :actorId AND m.recipientId = :peerId) OR (m.senderId = :peerId AND m.recipientId = :actorId))', { actorId, peerId });
  }

  async contacts(user: PlatformPrincipal) {
    const { organization, actor } = await this.actor(user);
    const people = await this.users.find({ where: actor.role === PlatformRole.OrganizerOwner
      ? { organizationId: organization.id, role: PlatformRole.OrganizerStaff, active: true }
      : { id: organization.ownerUserId, organizationId: organization.id, role: PlatformRole.OrganizerOwner, active: true } });
    if (!people.length) return [];
    const ids = people.map(person => person.id);
    const latest: Array<{ peerId: string; id: string; body: string; createdAt: Date; senderId: string; readAt: Date | null }> = await this.messages.query(`
      SELECT DISTINCT ON ("peerId") * FROM (
        SELECT id, left(body, 160) AS body, "createdAt", "senderId", "readAt",
          CASE WHEN "senderId"=$1 THEN "recipientId" ELSE "senderId" END AS "peerId"
        FROM team_messages WHERE "organizationId"=$2 AND ("senderId"=$1 OR "recipientId"=$1)
      ) thread WHERE "peerId"=ANY($3::uuid[]) ORDER BY "peerId", "createdAt" DESC, id DESC`, [actor.id, organization.id, ids]);
    const unread: Array<{ senderId: string; count: number }> = await this.messages.query(`SELECT "senderId", count(*)::int AS count FROM team_messages
      WHERE "organizationId"=$1 AND "recipientId"=$2 AND "readAt" IS NULL AND "senderId"=ANY($3::uuid[]) GROUP BY "senderId"`, [organization.id, actor.id, ids]);
    const lastById = new Map<string, { id: string; body: string; createdAt: Date; senderId: string; readAt: Date | null }>(latest.map(row => [row.peerId, row]));
    const unreadById = new Map<string, number>(unread.map(row => [row.senderId, row.count]));
    return people.map(person => ({
      id: person.id, fullName: person.fullName, email: person.email, role: person.role, jobRole: person.jobRole ?? 'other',
      unreadCount: unreadById.get(person.id) ?? 0, lastMessage: lastById.get(person.id) ?? null,
    })).sort((a, b) => Number(new Date(b.lastMessage?.createdAt ?? 0)) - Number(new Date(a.lastMessage?.createdAt ?? 0)) || a.fullName.localeCompare(b.fullName));
  }

  async history(user: PlatformPrincipal, peerId: string, before?: string) {
    const { organization, actor } = await this.conversation(user, peerId);
    const query = this.thread(organization.id, actor.id, peerId);
    if (before) {
      const cursor = await this.thread(organization.id, actor.id, peerId).andWhere('m.id = :before', { before }).getOne();
      if (!cursor) throw new NotFoundException('This message is not available');
      query.andWhere('(m.createdAt, m.id) < (SELECT "createdAt", id FROM team_messages WHERE id = :cursorId)', { cursorId: cursor.id });
    }
    const rows = await query.orderBy('m.createdAt', 'DESC').addOrderBy('m.id', 'DESC').take(51).getMany();
    const hasMore = rows.length > 50;
    const messages = rows.slice(0, 50).reverse();
    return { messages: messages.map(message => this.publicMessage(message)), hasMore };
  }

  async send(user: PlatformPrincipal, peerId: string, dto: SendTeamMessageDto) {
    const { organization, actor } = await this.conversation(user, peerId);
    const body = dto.body.trim();
    if (!body || body.length > 4000) throw new BadRequestException('Write a message of up to 4,000 characters');
    await this.messages.createQueryBuilder().insert().values({ organizationId: organization.id, senderId: actor.id, recipientId: peerId, clientMessageId: dto.clientMessageId, body }).orIgnore().execute();
    const message = await this.messages.findOneByOrFail({ senderId: actor.id, clientMessageId: dto.clientMessageId });
    if (message.organizationId !== organization.id || message.recipientId !== peerId || message.body !== body) {
      throw new ConflictException('That message reference was already used. Please send a new message.');
    }
    return this.publicMessage(message);
  }

  async markRead(user: PlatformPrincipal, peerId: string, throughId: string) {
    const { organization, actor } = await this.conversation(user, peerId);
    const through = await this.thread(organization.id, actor.id, peerId).andWhere('m.id = :throughId', { throughId }).getOne();
    if (!through) throw new NotFoundException('This message is not available');
    await this.messages.createQueryBuilder().update().set({ readAt: () => 'now()' })
      .where('"organizationId" = :organizationId AND "senderId" = :peerId AND "recipientId" = :actorId', { organizationId: organization.id, peerId, actorId: actor.id })
      .andWhere('"readAt" IS NULL AND ("createdAt", id) <= (SELECT "createdAt", id FROM team_messages WHERE id = :throughId)', { throughId: through.id }).execute();
    return { read: true };
  }

  async taskList(user: PlatformPrincipal, peerId: string) {
    const { organization, actor, peer } = await this.conversation(user, peerId);
    const organizerId = actor.role === PlatformRole.OrganizerOwner ? actor.id : peer.id;
    const assigneeId = actor.role === PlatformRole.OrganizerStaff ? actor.id : peer.id;
    return this.tasks.find({ where: { organizationId: organization.id, organizerId, assigneeId }, order: { createdAt: 'DESC', id: 'DESC' } });
  }

  async createTask(user: PlatformPrincipal, peerId: string, dto: CreateTeamTaskDto) {
    const { organization, actor } = await this.conversation(user, peerId);
    if (actor.role !== PlatformRole.OrganizerOwner) throw new ForbiddenException('Only the organizer can assign tasks');
    const title = dto.title.trim();
    if (!title || title.length > 500) throw new BadRequestException('Write a task of up to 500 characters');
    await this.tasks.createQueryBuilder().insert().values({ organizationId: organization.id, organizerId: actor.id, assigneeId: peerId, clientTaskId: dto.clientTaskId, title }).orIgnore().execute();
    const task = await this.tasks.findOneByOrFail({ organizerId: actor.id, clientTaskId: dto.clientTaskId });
    if (task.organizationId !== organization.id || task.assigneeId !== peerId || task.title !== title) throw new ConflictException('This task reference has already been used');
    return task;
  }

  async completeTask(user: PlatformPrincipal, peerId: string, taskId: string) {
    const { organization, actor, peer } = await this.conversation(user, peerId);
    if (actor.role !== PlatformRole.OrganizerStaff) throw new ForbiddenException('Only the assigned member can complete this task');
    const where = { id: taskId, organizationId: organization.id, organizerId: peer.id, assigneeId: actor.id };
    const task = await this.tasks.findOneBy(where);
    if (!task) throw new NotFoundException('This task is not available');
    // Completion is permanent and retries preserve the original completion time.
    await this.tasks.createQueryBuilder().update().set({ completedAt: () => 'now()' }).where(where).andWhere('"completedAt" IS NULL').execute();
    return this.tasks.findOneByOrFail(where);
  }

  private publicMessage(message: TeamMessageEntity) {
    return { id: message.id, senderId: message.senderId, recipientId: message.recipientId, body: message.body, createdAt: message.createdAt, readAt: message.readAt };
  }
}
