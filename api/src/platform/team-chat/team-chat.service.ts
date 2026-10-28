import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { EntityManager, In, Repository } from 'typeorm';
import { OrganizationEntity, PlatformUserEntity, TenantEntity } from '../entities';
import type { PlatformPrincipal } from '../auth/platform-user.decorator';
import { PlatformRole, TenantStatus } from '../platform.enums';
import { NotificationsService, type NotificationInput } from '../notifications/notifications.service';
import { formatTaskDeadline } from './task-deadline';
import { TeamTaskEntity } from './team-task.entity';
import { CreateTeamGroupDto, CreateTeamTaskDto, SendTeamMessageDto, UpdateTeamGroupDto } from './team-chat.dto';
import { TeamMessageEntity } from './team-message.entity';

type GroupRow = {
  id: string;
  organizationId: string;
  organizerId: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
};

type GroupMessageRow = {
  id: string;
  groupId: string;
  organizationId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  clientMessageId: string;
  body: string;
  createdAt: Date;
};

type GroupTaskRow = {
  id: string;
  groupId: string;
  organizationId: string;
  organizerId: string;
  clientTaskId: string;
  tenantId: string | null;
  weddingName: string | null;
  title: string;
  dueAt: Date | null;
  overdueNotifiedAt: Date | null;
  createdAt: Date;
  completedAt: Date | null;
  completedByUserId: string | null;
  completedByName: string | null;
};

const DESK_ROLES: readonly PlatformRole[] = [PlatformRole.SuperAdmin, PlatformRole.Support];
const CHAT_ALLOWED_ROLES: readonly PlatformRole[] = [
  PlatformRole.OrganizerOwner,
  PlatformRole.OrganizerStaff,
  PlatformRole.SuperAdmin,
  PlatformRole.Support,
];

@Injectable()
export class TeamChatService {
  private readonly logger = new Logger(TeamChatService.name);
  constructor(
    @InjectRepository(TenantEntity) private readonly tenants: Repository<TenantEntity>,
    private readonly notifications: NotificationsService,
    @InjectRepository(TeamTaskEntity) private readonly tasks: Repository<TeamTaskEntity>,
    @InjectRepository(TeamMessageEntity) private readonly messages: Repository<TeamMessageEntity>,
    @InjectRepository(OrganizationEntity) private readonly organizations: Repository<OrganizationEntity>,
    @InjectRepository(PlatformUserEntity) private readonly users: Repository<PlatformUserEntity>,
  ) {}

  private isDeskRole(role: PlatformRole) {
    return DESK_ROLES.includes(role);
  }

  private async actor(user: PlatformPrincipal): Promise<{ organization: OrganizationEntity | null; actor: PlatformUserEntity }> {
    if (!CHAT_ALLOWED_ROLES.includes(user.role)) {
      throw new ForbiddenException('Team messages are only available to organizers, their team, super admin and support');
    }
    const actor = await this.users.findOneBy({ id: user.id, active: true });
    if (!actor || !CHAT_ALLOWED_ROLES.includes(actor.role)) {
      throw new ForbiddenException('Your team messaging access is no longer available');
    }
    if (this.isDeskRole(actor.role)) {
      return { organization: null, actor };
    }
    if (!actor.organizationId) {
      throw new ForbiddenException('Your team messaging access is no longer available');
    }
    const organization = await this.organizations.findOneBy({ id: actor.organizationId });
    if (
      !organization ||
      organization.status !== TenantStatus.Active ||
      ![PlatformRole.OrganizerOwner, PlatformRole.OrganizerStaff].includes(actor.role) ||
      (actor.role === PlatformRole.OrganizerOwner && organization.ownerUserId !== actor.id)
    ) {
      throw new ForbiddenException('Your team messaging access is no longer available');
    }
    return { organization, actor };
  }

  private async conversation(user: PlatformPrincipal, peerId: string): Promise<{ organization: OrganizationEntity; actor: PlatformUserEntity; peer: PlatformUserEntity }> {
    const { organization, actor } = await this.actor(user);
    if (peerId === actor.id) {
      throw new NotFoundException('This conversation is not available');
    }

    // Super Admin or Support Team chatting with a Main Organizer
    if (this.isDeskRole(actor.role)) {
      const peer = await this.users.findOneBy({ id: peerId, role: PlatformRole.OrganizerOwner, active: true });
      if (!peer || !peer.organizationId) {
        throw new NotFoundException('This conversation is not available');
      }
      const peerOrg = await this.organizations.findOneBy({ id: peer.organizationId });
      if (!peerOrg || peerOrg.status !== TenantStatus.Active || peerOrg.ownerUserId !== peer.id) {
        throw new NotFoundException('This conversation is not available');
      }
      return { organization: peerOrg, actor, peer };
    }

    // Main Organizer chatting with their Staff OR with Super Admin / Support Team
    if (actor.role === PlatformRole.OrganizerOwner) {
      const peer = await this.users.findOneBy({ id: peerId, active: true });
      const isOwnStaff =
        peer &&
        peer.role === PlatformRole.OrganizerStaff &&
        peer.organizationId === organization!.id;
      const isPlatformDesk = peer && this.isDeskRole(peer.role);
      if (!isOwnStaff && !isPlatformDesk) {
        throw new NotFoundException('This conversation is not available');
      }
      return { organization: organization!, actor, peer: peer! };
    }

    // Organizer Staff chatting with their Main Organizer
    const peer = await this.users.findOneBy({
      id: peerId,
      organizationId: organization!.id,
      active: true,
    });
    if (!peer || peer.id !== organization!.ownerUserId || peer.role !== PlatformRole.OrganizerOwner) {
      throw new NotFoundException('This conversation is not available');
    }
    return { organization: organization!, actor, peer };
  }

  private thread(organizationId: string, actorId: string, peerId: string) {
    return this.messages.createQueryBuilder('m')
      .where('m.organizationId = :organizationId', { organizationId })
      .andWhere('((m.senderId = :actorId AND m.recipientId = :peerId) OR (m.senderId = :peerId AND m.recipientId = :actorId))', { actorId, peerId });
  }

  async contacts(user: PlatformPrincipal) {
    const { organization, actor } = await this.actor(user);

    // Super Admin and Support Team see all active Main Organizers across the platform
    if (this.isDeskRole(actor.role)) {
      const activeOrgs = await this.organizations.find({ where: { status: TenantStatus.Active } });
      if (!activeOrgs.length) return [];
      const orgById = new Map(activeOrgs.map(org => [org.id, org]));
      const ownerIds = activeOrgs.map(org => org.ownerUserId);
      const owners = await this.users.find({
        where: { id: In(ownerIds), role: PlatformRole.OrganizerOwner, active: true },
      });
      const people = owners.filter(
        person => person.organizationId && orgById.get(person.organizationId)?.ownerUserId === person.id,
      );
      if (!people.length) return [];
      const ids = people.map(person => person.id);
      const latest: Array<{ peerId: string; id: string; body: string; createdAt: Date; senderId: string; readAt: Date | null }> =
        await this.messages.query(
          `SELECT DISTINCT ON ("peerId") * FROM (
             SELECT id, left(body, 160) AS body, "createdAt", "senderId", "readAt",
               CASE WHEN "senderId"=$1 THEN "recipientId" ELSE "senderId" END AS "peerId"
             FROM team_messages WHERE ("senderId"=$1 OR "recipientId"=$1)
           ) thread WHERE "peerId"=ANY($2::uuid[]) ORDER BY "peerId", "createdAt" DESC, id DESC`,
          [actor.id, ids],
        );
      const unread: Array<{ senderId: string; count: number }> = await this.messages.query(
        `SELECT "senderId", count(*)::int AS count FROM team_messages
         WHERE "recipientId"=$1 AND "readAt" IS NULL AND "senderId"=ANY($2::uuid[]) GROUP BY "senderId"`,
        [actor.id, ids],
      );
      const lastById = new Map(latest.map(row => [row.peerId, row]));
      const unreadById = new Map(unread.map(row => [row.senderId, row.count]));
      return people.map(person => {
        const org = person.organizationId ? orgById.get(person.organizationId) : undefined;
        return {
          id: person.id,
          fullName: person.fullName,
          email: person.email,
          role: person.role,
          jobRole: person.jobRole ?? 'other',
          organizationId: person.organizationId ?? null,
          organizationName: org?.name ?? null,
          pinned: false,
          unreadCount: unreadById.get(person.id) ?? 0,
          lastMessage: lastById.get(person.id) ?? null,
        };
      }).sort(
        (a, b) =>
          Number(new Date(b.lastMessage?.createdAt ?? 0)) - Number(new Date(a.lastMessage?.createdAt ?? 0)) ||
          a.fullName.localeCompare(b.fullName),
      );
    }

    // Main Organizer sees pinned Super Admin + Support Team by default, plus their team members
    const [deskUsers, teamPeople] = await Promise.all([
      actor.role === PlatformRole.OrganizerOwner
        ? this.users.find({ where: { role: In([PlatformRole.SuperAdmin, PlatformRole.Support]), active: true } })
        : Promise.resolve([] as PlatformUserEntity[]),
      this.users.find({
        where: actor.role === PlatformRole.OrganizerOwner
          ? { organizationId: organization!.id, role: PlatformRole.OrganizerStaff, active: true }
          : { id: organization!.ownerUserId, organizationId: organization!.id, role: PlatformRole.OrganizerOwner, active: true },
      }),
    ]);

    deskUsers.sort((a, b) => {
      if (a.role !== b.role) return a.role === PlatformRole.SuperAdmin ? -1 : 1;
      return a.fullName.localeCompare(b.fullName);
    });

    const people = [...deskUsers, ...teamPeople];
    if (!people.length) return [];
    const ids = people.map(person => person.id);
    const latest: Array<{ peerId: string; id: string; body: string; createdAt: Date; senderId: string; readAt: Date | null }> = await this.messages.query(`
      SELECT DISTINCT ON ("peerId") * FROM (
        SELECT id, left(body, 160) AS body, "createdAt", "senderId", "readAt",
          CASE WHEN "senderId"=$1 THEN "recipientId" ELSE "senderId" END AS "peerId"
        FROM team_messages WHERE "organizationId"=$2 AND ("senderId"=$1 OR "recipientId"=$1)
      ) thread WHERE "peerId"=ANY($3::uuid[]) ORDER BY "peerId", "createdAt" DESC, id DESC`, [actor.id, organization!.id, ids]);
    const unread: Array<{ senderId: string; count: number }> = await this.messages.query(`SELECT "senderId", count(*)::int AS count FROM team_messages
      WHERE "organizationId"=$1 AND "recipientId"=$2 AND "readAt" IS NULL AND "senderId"=ANY($3::uuid[]) GROUP BY "senderId"`, [organization!.id, actor.id, ids]);
    const lastById = new Map<string, { id: string; body: string; createdAt: Date; senderId: string; readAt: Date | null }>(latest.map(row => [row.peerId, row]));
    const unreadById = new Map<string, number>(unread.map(row => [row.senderId, row.count]));

    return people.map(person => ({
      id: person.id,
      fullName: person.role === PlatformRole.SuperAdmin ? 'Platform Admin' : person.fullName,
      email: person.email,
      role: person.role,
      jobRole: person.jobRole ?? 'other',
      organizationId: person.organizationId ?? null,
      organizationName: person.role === PlatformRole.OrganizerOwner ? organization!.name : null,
      pinned: this.isDeskRole(person.role),
      unreadCount: unreadById.get(person.id) ?? 0,
      lastMessage: lastById.get(person.id) ?? null,
    })).sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (a.pinned && b.pinned && a.role !== b.role) {
        return a.role === PlatformRole.SuperAdmin ? -1 : 1;
      }
      return (
        Number(new Date(b.lastMessage?.createdAt ?? 0)) - Number(new Date(a.lastMessage?.createdAt ?? 0)) ||
        a.fullName.localeCompare(b.fullName)
      );
    });
  }

  async unreadSummary(user: PlatformPrincipal): Promise<{ totalUnread: number; directUnread: number; groupUnread: number }> {
    const { actor } = await this.actor(user);

    const directResult: Array<{ count: number }> = await this.messages.query(
      `SELECT count(*)::int AS count FROM team_messages
       WHERE "recipientId" = $1 AND "readAt" IS NULL`,
      [actor.id],
    );
    const directUnread = Number(directResult[0]?.count ?? 0);

    let groupUnread = 0;
    if (!this.isDeskRole(actor.role)) {
      const groupResult: Array<{ count: number }> = await this.messages.query(
        `SELECT count(*)::int AS count
         FROM team_chat_group_messages m
         JOIN team_chat_group_members gm ON gm."groupId" = m."groupId" AND gm."userId" = $1
         WHERE m."senderId" <> $1
           AND (gm."lastReadAt" IS NULL OR m."createdAt" > gm."lastReadAt")`,
        [actor.id],
      );
      groupUnread = Number(groupResult[0]?.count ?? 0);
    }

    return {
      totalUnread: directUnread + groupUnread,
      directUnread,
      groupUnread,
    };
  }

  // --- Group chats (Organizer creates/manages, members participate) ----------

  private async validateGroupMembers(organizationId: string, organizerId: string, memberIds: string[]) {
    const uniqueStaffIds = [...new Set((memberIds ?? []).filter(id => id !== organizerId))];
    if (!uniqueStaffIds.length) {
      throw new BadRequestException('Select at least one team member for this group');
    }
    const staff = await this.users.find({
      where: {
        id: In(uniqueStaffIds),
        organizationId,
        role: PlatformRole.OrganizerStaff,
        active: true,
      },
    });
    if (staff.length !== uniqueStaffIds.length) {
      throw new NotFoundException('Choose active team members from your organization');
    }
    return uniqueStaffIds;
  }

  private async requireGroupAccess(user: PlatformPrincipal, groupId: string) {
    const { organization, actor } = await this.actor(user);
    if (!organization) throw new NotFoundException('This group conversation is not available');
    const groups: GroupRow[] = await this.messages.query(
      'SELECT * FROM team_chat_groups WHERE id = $1 AND "organizationId" = $2 LIMIT 1',
      [groupId, organization.id],
    );
    const group = groups[0];
    if (!group) throw new NotFoundException('This group conversation is not available');
    if (actor.role !== PlatformRole.OrganizerOwner) {
      const membership: Array<{ userId: string }> = await this.messages.query(
        'SELECT "userId" FROM team_chat_group_members WHERE "groupId" = $1 AND "userId" = $2 LIMIT 1',
        [group.id, actor.id],
      );
      if (!membership.length) throw new NotFoundException('This group conversation is not available');
    }
    return { organization, actor, group };
  }

  async listGroups(user: PlatformPrincipal) {
    const { organization, actor } = await this.actor(user);
    if (!organization || this.isDeskRole(actor.role)) return [];
    const groups: GroupRow[] = actor.role === PlatformRole.OrganizerOwner
      ? await this.messages.query(
          'SELECT * FROM team_chat_groups WHERE "organizationId" = $1 ORDER BY "createdAt" DESC, id DESC',
          [organization.id],
        )
      : await this.messages.query(
          `SELECT g.* FROM team_chat_groups g
           INNER JOIN team_chat_group_members gm ON gm."groupId" = g.id
           WHERE g."organizationId" = $1 AND gm."userId" = $2
           ORDER BY g."createdAt" DESC, g.id DESC`,
          [organization.id, actor.id],
        );
    if (!groups.length) return [];
    const groupIds = groups.map(group => group.id);
    const memberRows: Array<{
      groupId: string;
      id: string;
      fullName: string;
      email: string;
      role: string;
      jobRole: string | null;
    }> = await this.messages.query(
      `SELECT gm."groupId", u.id, u."fullName", u.email, u.role, u."jobRole"
       FROM team_chat_group_members gm
       INNER JOIN platform_users u ON u.id = gm."userId"
       WHERE gm."groupId" = ANY($1::uuid[]) AND u."organizationId" = $2 AND u.active = true
       ORDER BY CASE WHEN u.role = 'organizer_owner' THEN 0 ELSE 1 END, u."fullName" ASC`,
      [groupIds, organization.id],
    );
    const latestRows: Array<{
      groupId: string;
      id: string;
      body: string;
      createdAt: Date;
      senderId: string;
      senderName: string;
    }> = await this.messages.query(
      `SELECT DISTINCT ON ("groupId") "groupId", id, left(body, 160) AS body, "createdAt", "senderId", "senderName"
       FROM team_chat_group_messages
       WHERE "groupId" = ANY($1::uuid[])
       ORDER BY "groupId", "createdAt" DESC, id DESC`,
      [groupIds],
    );
    const unreadRows: Array<{ groupId: string; count: number }> = await this.messages.query(
      `SELECT m."groupId", count(*)::int AS count
       FROM team_chat_group_messages m
       LEFT JOIN team_chat_group_members gm ON gm."groupId" = m."groupId" AND gm."userId" = $2
       WHERE m."groupId" = ANY($1::uuid[])
         AND m."senderId" <> $2
         AND (gm."lastReadAt" IS NULL OR m."createdAt" > gm."lastReadAt")
       GROUP BY m."groupId"`,
      [groupIds, actor.id],
    );
    const membersByGroup = new Map<string, Array<{ id: string; fullName: string; email: string; role: string; jobRole: string }>>();
    for (const row of memberRows) {
      const list = membersByGroup.get(row.groupId) ?? [];
      list.push({ id: row.id, fullName: row.fullName, email: row.email, role: row.role, jobRole: row.jobRole ?? 'other' });
      membersByGroup.set(row.groupId, list);
    }
    const lastByGroup = new Map(latestRows.map(row => [row.groupId, {
      id: row.id,
      body: row.body,
      createdAt: row.createdAt,
      senderId: row.senderId,
      senderName: row.senderName,
    }]));
    const unreadByGroup = new Map(unreadRows.map(row => [row.groupId, row.count]));

    return groups.map(group => {
      const members = membersByGroup.get(group.id) ?? [];
      return {
        id: group.id,
        name: group.name,
        organizerId: group.organizerId,
        createdAt: group.createdAt,
        members,
        memberCount: members.length,
        unreadCount: unreadByGroup.get(group.id) ?? 0,
        lastMessage: lastByGroup.get(group.id) ?? null,
      };
    }).sort((a, b) =>
      Number(new Date(b.lastMessage?.createdAt ?? b.createdAt)) - Number(new Date(a.lastMessage?.createdAt ?? a.createdAt)) ||
      a.name.localeCompare(b.name),
    );
  }

  async createGroup(user: PlatformPrincipal, dto: CreateTeamGroupDto) {
    const { organization, actor } = await this.actor(user);
    if (actor.role !== PlatformRole.OrganizerOwner || !organization) {
      throw new ForbiddenException('Only the main organizer can create or manage groups');
    }
    const name = dto.name?.trim();
    if (!name || name.length > 120) {
      throw new BadRequestException('Enter a group name of up to 120 characters');
    }
    const staffIds = await this.validateGroupMembers(organization.id, actor.id, dto.memberIds);
    const allMemberIds = [actor.id, ...staffIds];
    const groupId = await this.messages.manager.transaction(async manager => {
      const inserted: Array<{ id: string }> = await manager.query(
        'INSERT INTO team_chat_groups ("organizationId", "organizerId", name) VALUES ($1, $2, $3) RETURNING id',
        [organization.id, actor.id, name],
      );
      const id = inserted[0].id;
      for (const memberId of allMemberIds) {
        await manager.query(
          'INSERT INTO team_chat_group_members ("groupId", "userId", "lastReadAt") VALUES ($1, $2, now()) ON CONFLICT ("groupId", "userId") DO NOTHING',
          [id, memberId],
        );
      }
      return id;
    });
    const list = await this.listGroups(user);
    return list.find(item => item.id === groupId)!;
  }

  async updateGroup(user: PlatformPrincipal, groupId: string, dto: UpdateTeamGroupDto) {
    const { actor: caller } = await this.actor(user);
    if (caller.role !== PlatformRole.OrganizerOwner) {
      throw new ForbiddenException('Only the main organizer can create or manage groups');
    }
    const { organization, actor, group } = await this.requireGroupAccess(user, groupId);
    const nextName = dto.name !== undefined ? dto.name.trim() : group.name;
    if (!nextName || nextName.length > 120) {
      throw new BadRequestException('Enter a group name of up to 120 characters');
    }
    const staffIds = dto.memberIds !== undefined
      ? await this.validateGroupMembers(organization.id, actor.id, dto.memberIds)
      : null;

    await this.messages.manager.transaction(async manager => {
      await manager.query(
        'UPDATE team_chat_groups SET name = $1, "updatedAt" = now() WHERE id = $2 AND "organizationId" = $3',
        [nextName, group.id, organization.id],
      );
      if (staffIds) {
        const allMemberIds = [actor.id, ...staffIds];
        await manager.query(
          'DELETE FROM team_chat_group_members WHERE "groupId" = $1 AND NOT ("userId" = ANY($2::uuid[]))',
          [group.id, allMemberIds],
        );
        for (const memberId of allMemberIds) {
          await manager.query(
            'INSERT INTO team_chat_group_members ("groupId", "userId", "lastReadAt") VALUES ($1, $2, now()) ON CONFLICT ("groupId", "userId") DO NOTHING',
            [group.id, memberId],
          );
        }
      }
    });
    const list = await this.listGroups(user);
    return list.find(item => item.id === group.id)!;
  }

  async deleteGroup(user: PlatformPrincipal, groupId: string) {
    const { actor: caller } = await this.actor(user);
    if (caller.role !== PlatformRole.OrganizerOwner) {
      throw new ForbiddenException('Only the main organizer can create or manage groups');
    }
    const { organization, group } = await this.requireGroupAccess(user, groupId);
    await this.messages.manager.transaction(async manager => {
      await manager.query('DELETE FROM team_chat_group_tasks WHERE "groupId" = $1 AND "organizationId" = $2', [group.id, organization.id]);
      await manager.query('DELETE FROM team_chat_group_messages WHERE "groupId" = $1 AND "organizationId" = $2', [group.id, organization.id]);
      await manager.query('DELETE FROM team_chat_group_members WHERE "groupId" = $1', [group.id]);
      await manager.query('DELETE FROM team_chat_groups WHERE id = $1 AND "organizationId" = $2', [group.id, organization.id]);
    });
    return { deleted: true };
  }

  async groupHistory(user: PlatformPrincipal, groupId: string, before?: string) {
    const { group } = await this.requireGroupAccess(user, groupId);
    let rows: GroupMessageRow[];
    if (before) {
      const cursors: Array<{ id: string }> = await this.messages.query(
        'SELECT id FROM team_chat_group_messages WHERE id = $1 AND "groupId" = $2 LIMIT 1',
        [before, group.id],
      );
      if (!cursors.length) throw new NotFoundException('This message is not available');
      rows = await this.messages.query(
        `SELECT * FROM team_chat_group_messages
         WHERE "groupId" = $1
           AND ("createdAt", id) < (SELECT "createdAt", id FROM team_chat_group_messages WHERE id = $2)
         ORDER BY "createdAt" DESC, id DESC
         LIMIT 51`,
        [group.id, before],
      );
    } else {
      rows = await this.messages.query(
        'SELECT * FROM team_chat_group_messages WHERE "groupId" = $1 ORDER BY "createdAt" DESC, id DESC LIMIT 51',
        [group.id],
      );
    }
    const hasMore = rows.length > 50;
    const messages = rows.slice(0, 50).reverse().map(row => this.publicGroupMessage(row));
    return { messages, hasMore };
  }

  async sendGroupMessage(user: PlatformPrincipal, groupId: string, dto: SendTeamMessageDto) {
    const { organization, actor, group } = await this.requireGroupAccess(user, groupId);
    const body = dto.body.trim();
    if (!body || body.length > 4000) throw new BadRequestException('Write a message of up to 4,000 characters');
    const senderName = (actor.fullName || actor.email).slice(0, 120);
    const senderRole = actor.role === PlatformRole.OrganizerOwner ? 'organizer_owner' : (actor.jobRole ?? 'other').slice(0, 120);
    await this.messages.query(
      `INSERT INTO team_chat_group_messages ("groupId", "organizationId", "senderId", "senderName", "senderRole", "clientMessageId", body)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT ("senderId", "clientMessageId") DO NOTHING`,
      [group.id, organization.id, actor.id, senderName, senderRole, dto.clientMessageId, body],
    );
    const rows: GroupMessageRow[] = await this.messages.query(
      'SELECT * FROM team_chat_group_messages WHERE "senderId" = $1 AND "clientMessageId" = $2 LIMIT 1',
      [actor.id, dto.clientMessageId],
    );
    const message = rows[0];
    if (!message || message.organizationId !== organization.id || message.groupId !== group.id || message.body !== body) {
      throw new ConflictException('That message reference was already used. Please send a new message.');
    }
    await this.messages.query(
      `INSERT INTO team_chat_group_members ("groupId", "userId", "lastReadAt")
       VALUES ($1, $2, (SELECT "createdAt" FROM team_chat_group_messages WHERE id = $3 AND "groupId" = $1))
       ON CONFLICT ("groupId", "userId")
       DO UPDATE SET "lastReadAt" = GREATEST(COALESCE(team_chat_group_members."lastReadAt", 'epoch'::timestamptz), EXCLUDED."lastReadAt")`,
      [group.id, actor.id, message.id],
    );
    return this.publicGroupMessage(message);
  }

  async markGroupRead(user: PlatformPrincipal, groupId: string, throughId: string) {
    const { actor, group } = await this.requireGroupAccess(user, groupId);
    const rows: Array<{ id: string }> = await this.messages.query(
      'SELECT id FROM team_chat_group_messages WHERE id = $1 AND "groupId" = $2 LIMIT 1',
      [throughId, group.id],
    );
    if (!rows.length) throw new NotFoundException('This message is not available');
    await this.messages.query(
      `INSERT INTO team_chat_group_members ("groupId", "userId", "lastReadAt")
       VALUES ($1, $2, (SELECT "createdAt" FROM team_chat_group_messages WHERE id = $3 AND "groupId" = $1))
       ON CONFLICT ("groupId", "userId")
       DO UPDATE SET "lastReadAt" = GREATEST(COALESCE(team_chat_group_members."lastReadAt", 'epoch'::timestamptz), EXCLUDED."lastReadAt")`,
      [group.id, actor.id, throughId],
    );
    return { read: true };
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

  async taskWeddings(user: PlatformPrincipal) {
    const { organization, actor } = await this.actor(user);
    if (actor.role !== PlatformRole.OrganizerOwner || !organization) throw new ForbiddenException('Only the organizer can assign tasks');
    return this.tenants.find({ where: { organizationId: organization.id, status: TenantStatus.Active }, select: { id: true, name: true }, order: { name: 'ASC', id: 'ASC' } });
  }

  async taskList(user: PlatformPrincipal, peerId: string) {
    const { organization, actor, peer } = await this.conversation(user, peerId);
    if (this.isDeskRole(actor.role) || this.isDeskRole(peer.role)) {
      throw new ForbiddenException('Tasks are only available between an organizer and their team members');
    }
    const organizerId = actor.role === PlatformRole.OrganizerOwner ? actor.id : peer.id;
    const assigneeId = actor.role === PlatformRole.OrganizerStaff ? actor.id : peer.id;
    return this.tasks.find({ where: { organizationId: organization.id, organizerId, assigneeId }, order: { createdAt: 'DESC', id: 'DESC' } });
  }

  async createTask(user: PlatformPrincipal, peerId: string, dto: CreateTeamTaskDto) {
    const { organization, actor, peer } = await this.conversation(user, peerId);
    if (actor.role !== PlatformRole.OrganizerOwner || peer.role !== PlatformRole.OrganizerStaff) {
      throw new ForbiddenException('Only the organizer can assign tasks');
    }
    if (!dto.tenantId) throw new BadRequestException('Choose a wedding for this task');
    const wedding = await this.tenants.findOneBy({ id: dto.tenantId, organizationId: organization.id, status: TenantStatus.Active });
    if (!wedding) throw new NotFoundException('Choose an active wedding from your organization');
    const title = dto.title.trim();
    if (!title || title.length > 500) throw new BadRequestException('Write a task of up to 500 characters');
    const dueAt = new Date(dto.dueAt);
    if (!dto.dueAt || !Number.isFinite(dueAt.getTime())) throw new BadRequestException('Choose a valid task deadline');
    let recipients: string[] = [];
    let notification: NotificationInput | undefined;
    const task = await this.tasks.manager.transaction(async manager => {
      const inserted = await manager.createQueryBuilder().insert().into(TeamTaskEntity).values({
        organizationId: organization.id, organizerId: actor.id, assigneeId: peerId,
        clientTaskId: dto.clientTaskId, title, tenantId: wedding.id, weddingName: wedding.name, dueAt,
      }).orIgnore().returning('id').execute();
      const task = await manager.findOneByOrFail(TeamTaskEntity, { organizerId: actor.id, clientTaskId: dto.clientTaskId });
      if (task.organizationId !== organization.id || task.assigneeId !== peerId || task.title !== title ||
        task.tenantId !== wedding.id || task.dueAt?.getTime() !== dueAt.getTime()) {
        throw new ConflictException('This task reference has already been used');
      }
      if (inserted.raw.length) {
        if (dueAt.getTime() <= Date.now()) throw new BadRequestException('Choose a deadline in the future');
        notification = {
          type: 'task_assigned', title: 'New task assigned', tenantId: task.tenantId,
          body: `${actor.fullName} assigned you "${task.title}" for ${task.weddingName}. Deadline: ${formatTaskDeadline(dueAt)}.`,
          dedupeKey: `team-task-assigned:${task.id}`,
        };
        await manager.insert(TeamMessageEntity, {
          organizationId: organization.id, senderId: actor.id, recipientId: peerId,
          clientMessageId: randomUUID(), body: notification.body, readAt: null,
        });
        recipients = await this.notifications.enqueueUsers(manager, [peerId], notification);
      }
      return task;
    });
    if (notification) await this.notifications.pushToUsers(recipients, notification)
      .catch(error => this.logger.warn(`Task assignment push could not be delivered: ${String(error)}`));
    return task;
  }

  async completeTask(user: PlatformPrincipal, peerId: string, taskId: string) {
    const { organization, actor, peer } = await this.conversation(user, peerId);
    if (actor.role !== PlatformRole.OrganizerStaff || peer.role !== PlatformRole.OrganizerOwner) {
      throw new ForbiddenException('Only the assigned member can complete this task');
    }
    const where = { id: taskId, organizationId: organization.id, organizerId: peer.id, assigneeId: actor.id };
    let recipients: string[] = [];
    let notification: NotificationInput | undefined;
    const task = await this.tasks.manager.transaction(async manager => {
      const task = await manager.findOne(TeamTaskEntity, { where, lock: { mode: 'pessimistic_write' } });
      if (!task) throw new NotFoundException('This task is not available');
      if (!task.completedAt) {
        task.completedAt = new Date();
        await manager.save(task);
        notification = { type: 'task_completed', title: 'Task completed', tenantId: task.tenantId,
          body: `${actor.fullName} completed "${task.title}"${task.weddingName ? ` for ${task.weddingName}` : ''}.`, dedupeKey: `team-task-completed:${task.id}` };
        await manager.insert(TeamMessageEntity, {
          organizationId: organization.id,
          senderId: actor.id,
          recipientId: peer.id,
          clientMessageId: randomUUID(),
          body: notification.body,
          readAt: null,
        });
        recipients = await this.notifications.enqueueUsers(manager, [peer.id], notification);
      }
      return task;
    });
    if (notification) await this.notifications.pushToUsers(recipients, notification).catch(error => this.logger.warn(`Task push could not be delivered: ${String(error)}`));
    return task;
  }

  private publicMessage(message: TeamMessageEntity) {
    return { id: message.id, senderId: message.senderId, recipientId: message.recipientId, body: message.body, createdAt: message.createdAt, readAt: message.readAt };
  }

  private async groupRecipientUserIds(manager: EntityManager, group: GroupRow): Promise<string[]> {
    const rows: Array<{ id: string }> = await manager.query(
      `SELECT DISTINCT u.id
       FROM platform_users u
       LEFT JOIN team_chat_group_members gm ON gm."userId" = u.id AND gm."groupId" = $1
       WHERE u."organizationId" = $2
         AND u.active = true
         AND (gm."userId" IS NOT NULL OR u.id = $3)`,
      [group.id, group.organizationId, group.organizerId],
    );
    return rows.map(row => row.id);
  }

  async groupTaskList(user: PlatformPrincipal, groupId: string) {
    const { organization, group } = await this.requireGroupAccess(user, groupId);
    const rows: GroupTaskRow[] = await this.tasks.query(
      `SELECT * FROM team_chat_group_tasks
       WHERE "groupId" = $1 AND "organizationId" = $2
       ORDER BY "createdAt" DESC, id DESC`,
      [group.id, organization.id],
    );
    return rows.map(row => this.publicGroupTask(row));
  }

  async createGroupTask(user: PlatformPrincipal, groupId: string, dto: CreateTeamTaskDto) {
    const { organization, actor, group } = await this.requireGroupAccess(user, groupId);
    if (actor.role !== PlatformRole.OrganizerOwner) {
      throw new ForbiddenException('Only the organizer can assign tasks');
    }
    if (!dto.tenantId) throw new BadRequestException('Choose a wedding for this task');
    const wedding = await this.tenants.findOneBy({ id: dto.tenantId, organizationId: organization.id, status: TenantStatus.Active });
    if (!wedding) throw new NotFoundException('Choose an active wedding from your organization');
    const title = dto.title.trim();
    if (!title || title.length > 500) throw new BadRequestException('Write a task of up to 500 characters');
    const dueAt = new Date(dto.dueAt);
    if (!dto.dueAt || !Number.isFinite(dueAt.getTime())) throw new BadRequestException('Choose a valid task deadline');

    let recipients: string[] = [];
    let notification: NotificationInput | undefined;
    const task = await this.tasks.manager.transaction(async manager => {
      const inserted: Array<{ id: string }> = await manager.query(
        `INSERT INTO team_chat_group_tasks ("groupId", "organizationId", "organizerId", "clientTaskId", "tenantId", "weddingName", title, "dueAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT ("organizerId", "clientTaskId") DO NOTHING
         RETURNING id`,
        [group.id, organization.id, actor.id, dto.clientTaskId, wedding.id, wedding.name, title, dueAt],
      );
      const found: GroupTaskRow[] = await manager.query(
        'SELECT * FROM team_chat_group_tasks WHERE "organizerId" = $1 AND "clientTaskId" = $2 LIMIT 1',
        [actor.id, dto.clientTaskId],
      );
      const taskRow = found[0];
      if (
        !taskRow ||
        taskRow.organizationId !== organization.id ||
        taskRow.groupId !== group.id ||
        taskRow.title !== title ||
        taskRow.tenantId !== wedding.id ||
        (taskRow.dueAt ? new Date(taskRow.dueAt).getTime() : 0) !== dueAt.getTime()
      ) {
        throw new ConflictException('This task reference has already been used');
      }
      if (inserted.length) {
        if (dueAt.getTime() <= Date.now()) throw new BadRequestException('Choose a deadline in the future');
        const senderName = (actor.fullName || actor.email).slice(0, 120);
        const body = `${senderName} assigned group task "${taskRow.title}" for ${taskRow.weddingName} in "${group.name}". Deadline: ${formatTaskDeadline(dueAt)}.`;
        notification = {
          type: 'task_assigned',
          title: `New group task · ${group.name}`,
          tenantId: taskRow.tenantId,
          body,
          dedupeKey: `group-task-assigned:${taskRow.id}`,
        };
        const msgInserted: Array<{ id: string }> = await manager.query(
          `INSERT INTO team_chat_group_messages ("groupId", "organizationId", "senderId", "senderName", "senderRole", "clientMessageId", body)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING id`,
          [group.id, organization.id, actor.id, senderName, 'organizer_owner', randomUUID(), body],
        );
        if (msgInserted[0]?.id) {
          await manager.query(
            `INSERT INTO team_chat_group_members ("groupId", "userId", "lastReadAt")
             VALUES ($1, $2, (SELECT "createdAt" FROM team_chat_group_messages WHERE id = $3 AND "groupId" = $1))
             ON CONFLICT ("groupId", "userId")
             DO UPDATE SET "lastReadAt" = GREATEST(COALESCE(team_chat_group_members."lastReadAt", 'epoch'::timestamptz), EXCLUDED."lastReadAt")`,
            [group.id, actor.id, msgInserted[0].id],
          );
        }
        const memberUserIds = await this.groupRecipientUserIds(manager, group);
        recipients = await this.notifications.enqueueUsers(manager, memberUserIds, notification);
      }
      return taskRow;
    });
    if (notification) {
      await this.notifications.pushToUsers(recipients, notification)
        .catch(error => this.logger.warn(`Group task assignment push could not be delivered: ${String(error)}`));
    }
    return this.publicGroupTask(task);
  }

  async completeGroupTask(user: PlatformPrincipal, groupId: string, taskId: string) {
    const { organization, actor, group } = await this.requireGroupAccess(user, groupId);
    let recipients: string[] = [];
    let notification: NotificationInput | undefined;
    const task = await this.tasks.manager.transaction(async manager => {
      const locked: GroupTaskRow[] = await manager.query(
        'SELECT * FROM team_chat_group_tasks WHERE id = $1 AND "groupId" = $2 AND "organizationId" = $3 FOR UPDATE',
        [taskId, group.id, organization.id],
      );
      let taskRow = locked[0];
      if (!taskRow) throw new NotFoundException('This task is not available');
      if (!taskRow.completedAt) {
        const completerName = (actor.fullName || actor.email).slice(0, 120);
        const senderRole = actor.role === PlatformRole.OrganizerOwner ? 'organizer_owner' : (actor.jobRole ?? 'other').slice(0, 120);
        const updated: GroupTaskRow[] = await manager.query(
          `WITH updated AS (
             UPDATE team_chat_group_tasks
             SET "completedAt" = now(), "completedByUserId" = $1, "completedByName" = $2
             WHERE id = $3
             RETURNING *
           ) SELECT * FROM updated`,
          [actor.id, completerName, taskRow.id],
        );
        taskRow = updated[0];
        const body = `${completerName} completed group task "${taskRow.title}"${taskRow.weddingName ? ` for ${taskRow.weddingName}` : ''} in "${group.name}".`;
        notification = {
          type: 'task_completed',
          title: `Group task completed · ${group.name}`,
          tenantId: taskRow.tenantId,
          body,
          dedupeKey: `group-task-completed:${taskRow.id}`,
        };
        const msgInserted: Array<{ id: string }> = await manager.query(
          `INSERT INTO team_chat_group_messages ("groupId", "organizationId", "senderId", "senderName", "senderRole", "clientMessageId", body)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING id`,
          [group.id, organization.id, actor.id, completerName, senderRole, randomUUID(), body],
        );
        if (msgInserted[0]?.id) {
          await manager.query(
            `INSERT INTO team_chat_group_members ("groupId", "userId", "lastReadAt")
             VALUES ($1, $2, (SELECT "createdAt" FROM team_chat_group_messages WHERE id = $3 AND "groupId" = $1))
             ON CONFLICT ("groupId", "userId")
             DO UPDATE SET "lastReadAt" = GREATEST(COALESCE(team_chat_group_members."lastReadAt", 'epoch'::timestamptz), EXCLUDED."lastReadAt")`,
            [group.id, actor.id, msgInserted[0].id],
          );
        }
        const memberUserIds = await this.groupRecipientUserIds(manager, group);
        recipients = await this.notifications.enqueueUsers(manager, memberUserIds, notification);
      }
      return taskRow;
    });
    if (notification) {
      await this.notifications.pushToUsers(recipients, notification)
        .catch(error => this.logger.warn(`Group task completion push could not be delivered: ${String(error)}`));
    }
    return this.publicGroupTask(task);
  }

  private publicGroupTask(task: GroupTaskRow) {
    return {
      id: task.id,
      groupId: task.groupId,
      organizationId: task.organizationId,
      organizerId: task.organizerId,
      assigneeId: task.groupId,
      tenantId: task.tenantId,
      weddingName: task.weddingName,
      title: task.title,
      dueAt: task.dueAt,
      overdueNotifiedAt: task.overdueNotifiedAt,
      createdAt: task.createdAt,
      completedAt: task.completedAt,
      completedByUserId: task.completedByUserId,
      completedByName: task.completedByName,
    };
  }

  private publicGroupMessage(message: GroupMessageRow) {
    return {
      id: message.id,
      groupId: message.groupId,
      senderId: message.senderId,
      senderName: message.senderName,
      senderRole: message.senderRole,
      body: message.body,
      createdAt: message.createdAt,
    };
  }
}
