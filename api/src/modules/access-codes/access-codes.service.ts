import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import { In, Not, Repository } from 'typeorm';
import { UserRole } from '../../common/enums';
import { AccessCodeEntity } from '../../database/entities';
import { PlatformUserEntity } from '../../platform/entities';
import { PlatformRole } from '../../platform/platform.enums';
import { CreateAccessCodeDto, UpdateAccessCodeDto } from './access-codes.dto';

const BCRYPT_COST = 12;

@Injectable()
export class AccessCodesService {
  constructor(
    @InjectRepository(AccessCodeEntity) private readonly codes: Repository<AccessCodeEntity>,
    @InjectRepository(PlatformUserEntity) private readonly platformUsers: Repository<PlatformUserEntity>,
  ) {}

  /**
   * All logins, newest first, each marked with who really owns it.
   *
   * Some of these rows are not this dashboard's to manage: they are the
   * wedding-side half of a platform account — the organiser's own login, or
   * the couple's — created when the wedding was set up or the client invited.
   * They are shown so it is obvious who can get in, and flagged so the panel
   * can say whose they are and keep its delete button away from them.
   */
  async list(tenantId: string) {
    const rows = await this.codes.find({ where: { tenantId }, order: { createdAt: 'DESC' } });
    const platformIds = rows.map((row) => row.platformUserId).filter(Boolean) as string[];
    const owners = platformIds.length
      ? await this.platformUsers.find({ where: { id: In(platformIds) } })
      : [];
    const roleByUser = new Map(owners.map((owner) => [owner.id, owner.role]));

    return rows.map((row) => ({
      ...row,
      /** True when this login mirrors a platform account and is managed there. */
      managed: !!row.platformUserId,
      /** Whose login it is, in words this dashboard can show. */
      managedFor: row.platformUserId ? this.ownerKind(roleByUser.get(row.platformUserId)) : null,
    }));
  }

  private ownerKind(role: PlatformRole | undefined): 'organizer' | 'couple' | null {
    if (role === PlatformRole.OrganizerOwner || role === PlatformRole.OrganizerStaff) return 'organizer';
    if (role === PlatformRole.Client || role === PlatformRole.Owner) return 'couple';
    return null;
  }

  /**
   * Stops this dashboard from editing or deleting a login that belongs to a
   * platform account.
   *
   * Those logins are granted and revoked from the product side — the organiser
   * console for a client's access, the team page for a colleague's. Allowing
   * them to be removed here let anyone with full access delete the organiser's
   * own login and lock them out of a wedding they run and pay for, and let the
   * two places disagree about who may do what.
   */
  private assertNotManaged(code: AccessCodeEntity, action: 'change' | 'delete') {
    if (!code.platformUserId) return;
    throw new BadRequestException(
      action === 'delete'
        ? 'This login belongs to an account and cannot be deleted here. Remove their access from the organiser dashboard instead.'
        : 'This login belongs to an account. Change what they can do from the organiser dashboard instead.',
    );
  }

  async create(tenantId: string, dto: CreateAccessCodeDto) {
    await this.ensureUnique(tenantId, dto.code, dto.label);
    const passwordHash = dto.role === UserRole.Organizer
      ? await bcrypt.hash(dto.code, BCRYPT_COST)
      : null;
    const entity = this.codes.create({
      tenantId,
      label: dto.label.trim(),
      code: dto.code,
      role: dto.role,
      // Attending only matters for guests; admins are always treated as attending.
      attending: dto.role === UserRole.Guest ? dto.attending ?? true : true,
      // Designation & section grants only apply to organiser (team-member) logins.
      designation: dto.role === UserRole.Organizer ? dto.designation?.trim() || null : null,
      permissions: dto.role === UserRole.Organizer ? dto.permissions ?? null : null,
      passwordHash,
      active: true,
    });
    return this.codes.save(entity);
  }

  async update(tenantId: string, id: string, dto: UpdateAccessCodeDto) {
    const code = await this.codes.findOne({ where: { id, tenantId } });
    if (!code) throw new NotFoundException('Login not found');
    this.assertNotManaged(code, 'change');
    await this.ensureUnique(tenantId, dto.code, dto.label, id);
    const previousRole = code.role;
    Object.assign(code, {
      label: dto.label?.trim() ?? code.label,
      code: dto.code ?? code.code,
      role: dto.role ?? code.role,
      active: dto.active ?? code.active,
    });
    const role = dto.role ?? code.role;
    code.attending = role === UserRole.Guest ? dto.attending ?? code.attending : true;
    if (role === UserRole.Organizer && (dto.code !== undefined || previousRole !== UserRole.Organizer || !code.passwordHash)) {
      code.passwordHash = await bcrypt.hash(code.code, BCRYPT_COST);
      code.tokenVersion = (code.tokenVersion ?? 0) + 1;
    } else if (role === UserRole.Guest && code.passwordHash) {
      code.passwordHash = null;
      code.tokenVersion = (code.tokenVersion ?? 0) + 1;
    }
    // Keep designation & section grants in sync with the (possibly updated) role.
    if (role === UserRole.Organizer) {
      if (dto.designation !== undefined) code.designation = dto.designation.trim() || null;
      if (dto.permissions !== undefined) code.permissions = dto.permissions;
    } else {
      code.designation = null;
      code.permissions = null;
    }
    return this.codes.save(code);
  }

  async remove(tenantId: string, id: string) {
    const code = await this.codes.findOne({ where: { id, tenantId } });
    if (!code) throw new NotFoundException('Login not found');
    this.assertNotManaged(code, 'delete');
    await this.codes.delete({ id, tenantId });
    return { deleted: true };
  }

  /**
   * Guards the per-workspace unique `code`/`label` indexes with a friendly 409.
   * Scoped to one workspace: another couple already using 1234 is none of this
   * couple's business, and must not stop them from using it too.
   */
  private async ensureUnique(tenantId: string, code?: string, label?: string, exceptId?: string) {
    const not = exceptId ? Not(exceptId) : undefined;
    if (code) {
      const clash = await this.codes.findOne({ where: { tenantId, code, ...(not ? { id: not } : {}) } });
      if (clash) throw new ConflictException('That 4-digit code is already in use');
    }
    if (label) {
      const clash = await this.codes.findOne({ where: { tenantId, label: label.trim(), ...(not ? { id: not } : {}) } });
      if (clash) throw new ConflictException('That name is already in use');
    }
  }
}
