import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { UserRole } from '../../common/enums';
import { AccessCodeEntity } from '../../database/entities';
import { TenantEntity } from '../entities';

/** A fresh 4-digit code. Only ever has to be unique inside one workspace. */
function randomCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

/**
 * Creates the logins a wedding site needs to be usable the moment it exists:
 * an admin login for whoever runs it and a guest code to hand out. Shared by
 * couple signup and by an organiser creating a wedding for a client, so both
 * routes produce identically shaped workspaces.
 */
@Injectable()
export class SiteProvisioningService {
  constructor(
    @InjectRepository(AccessCodeEntity) private readonly accessCodes: Repository<AccessCodeEntity>,
  ) {}

  /**
   * The two logins every new workspace starts with. The admin login reuses the
   * platform password hash it is given, so the person who created the wedding
   * has one password rather than two.
   */
  async provisionWeddingLogins(
    tenant: TenantEntity,
    adminPasswordHash: string,
    adminPlatformUserId?: string | null,
    manager?: EntityManager,
  ): Promise<{ guestCode: string }> {
    const repository = manager?.getRepository(AccessCodeEntity) ?? this.accessCodes;
    const owner = await repository.save(
      repository.create({
        tenantId: tenant.id,
        platformUserId: adminPlatformUserId ?? null,
        label: `${tenant.slug}-owner`,
        // `code` is unique per workspace and unused for password logins; a
        // random value satisfies the constraint without meaning anything.
        code: randomCode(),
        role: UserRole.SuperAdmin,
        attending: true,
        passwordHash: adminPasswordHash,
        active: true,
      }),
    );
    let guestCode = randomCode();
    while (guestCode === owner.code) guestCode = randomCode();
    const guests = await repository.save(
      repository.create({
        tenantId: tenant.id,
        label: `${tenant.slug}-guests`,
        code: guestCode,
        role: UserRole.Guest,
        attending: true,
        active: true,
      }),
    );
    return { guestCode: guests.code };
  }

  /**
   * The site login behind a client's (or a staff member's) platform account.
   * Re-invited or re-permissioned people must not collect a second login, so
   * an existing row for the same platform user is updated in place.
   *
   * `permissions === null` means every section, matching how AdminGuard reads
   * the field; an empty array is read-only, which the guard enforces by
   * granting no section at all.
   */
  async upsertMemberSiteLogin(input: {
    tenant: TenantEntity;
    platformUserId: string;
    label: string;
    passwordHash: string;
    permissions: string[] | null;
    designation?: string | null;
  }): Promise<AccessCodeEntity | null> {
    const existing = await this.accessCodes.findOne({
      where: { tenantId: input.tenant.id, platformUserId: input.platformUserId },
    });
    // Full access is the site's super-admin role; anything narrower is an
    // organiser login, which is the role AdminGuard checks sections against.
    const role = input.permissions === null ? UserRole.SuperAdmin : UserRole.Organizer;

    if (existing) {
      existing.role = role;
      existing.permissions = input.permissions;
      existing.passwordHash = input.passwordHash;
      existing.designation = input.designation ?? existing.designation ?? null;
      existing.active = true;
      // Re-granting access ends any session issued under the old permissions.
      existing.tokenVersion += 1;
      return this.accessCodes.save(existing);
    }

    return this.saveWithCodeRetry(
      this.accessCodes.create({
        tenantId: input.tenant.id,
        platformUserId: input.platformUserId,
        label: input.label.slice(0, 64),
        code: randomCode(),
        role,
        attending: true,
        permissions: input.permissions,
        designation: input.designation ?? null,
        passwordHash: input.passwordHash,
        active: true,
      }),
    );
  }

  /** The guest code to hand out for one workspace. */
  async guestCodeFor(tenant: Pick<TenantEntity, 'id' | 'slug'>): Promise<string | null> {
    const row = await this.accessCodes
      .findOne({ where: { tenantId: tenant.id, role: UserRole.Guest }, order: { createdAt: 'ASC' } })
      .catch(() => null);
    return row?.code ?? null;
  }

  /**
   * Points every site login belonging to a platform account at a new password
   * hash, and revokes the sessions those logins had. Called on password change
   * so an organiser running eight weddings still has exactly one password.
   */
  async syncPasswordForUser(platformUserId: string, passwordHash: string) {
    await this.accessCodes.update(
      { platformUserId },
      { passwordHash, tokenVersion: () => '"tokenVersion" + 1' },
    );
  }

  /**
   * Two workspaces can land on the same random 4-digit code. Retry rather than
   * fail the whole signup or wedding creation over a collision.
   *
   * Rethrows once the retries are spent instead of returning null. A silent
   * null here produced the worst possible outcome: a wedding created with no
   * guest code, or a client with a membership but no login to use it with,
   * and nothing anywhere saying so.
   */
  private async saveWithCodeRetry(row: AccessCodeEntity): Promise<AccessCodeEntity> {
    let lastError: unknown;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        return await this.accessCodes.save(row);
      } catch (error) {
        lastError = error;
        row.code = randomCode();
      }
    }
    throw lastError;
  }
}
