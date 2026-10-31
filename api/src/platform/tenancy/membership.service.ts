import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { OrganizationEntity, TenantEntity, TenantMemberEntity } from '../entities';
import { PlatformRole, TenantMemberRole } from '../platform.enums';
import type { PlatformPrincipal } from '../auth/platform-user.decorator';

/** What a platform account may do inside one wedding. */
export type TenantAccess = {
  tenant: TenantEntity;
  /** Section keys, or `null` for every section — same meaning as AdminGuard. */
  permissions: string[] | null;
  /** True for the organisation that owns the wedding, and for us. */
  canManageBilling: boolean;
  /** How they are attached: as the owning organiser, or as a member. */
  via: 'platform_admin' | 'organization' | 'membership' | 'own_workspace';
};

/**
 * The single answer to "may this account touch this wedding, and how much of
 * it?". Every organiser and client endpoint goes through here rather than
 * trusting a tenant id in the request, which is what stops one agency from
 * reading another's client list by guessing a uuid.
 */
@Injectable()
export class MembershipService {
  constructor(
    @InjectRepository(TenantMemberEntity) private readonly members: Repository<TenantMemberEntity>,
    @InjectRepository(TenantEntity) private readonly tenants: Repository<TenantEntity>,
    @InjectRepository(OrganizationEntity) private readonly organizations: Repository<OrganizationEntity>,
  ) {}

  /**
   * Resolves access or throws. Ordered from strongest claim to weakest so the
   * returned `permissions` is always the best one the account has.
   */
  async requireAccess(user: PlatformPrincipal, tenantId: string): Promise<TenantAccess> {
    const tenant = await this.tenants.findOne({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Wedding not found');

    if (user.role === PlatformRole.SuperAdmin) {
      return { tenant, permissions: null, canManageBilling: true, via: 'platform_admin' };
    }
    // A direct-signup couple's own workspace.
    if (user.tenantId && user.tenantId === tenant.id) {
      return { tenant, permissions: null, canManageBilling: true, via: 'own_workspace' };
    }
    // The organisation that bought this wedding. Its owner sees everything in
    // it; staff reach it only through an explicit membership, below.
    if (
      user.role === PlatformRole.OrganizerOwner &&
      user.organizationId &&
      tenant.organizationId === user.organizationId
    ) {
      const organization = await this.organizations.findOne({ where: { id: user.organizationId } });
      if (organization?.status !== 'active') throw new ForbiddenException('This organiser account is suspended');
      if (organization) {
        return {
          tenant,
          permissions: null,
          canManageBilling: user.role === PlatformRole.OrganizerOwner,
          via: 'organization',
        };
      }
    }

    const membership = await this.members.findOne({ where: { tenantId: tenant.id, userId: user.id } });
    if (membership) {
      if (tenant.organizationId) {
        const organization = await this.organizations.findOne({ where: { id: tenant.organizationId } });
        if (!organization || organization.status !== 'active') throw new ForbiddenException('This organiser account is suspended');
        if (user.role === PlatformRole.OrganizerStaff && user.organizationId !== tenant.organizationId) throw new NotFoundException('Wedding not found');
      }
      return {
        tenant,
        permissions: membership.permissions ?? null,
        // Clients and staff never see what the organiser paid.
        canManageBilling: false,
        via: 'membership',
      };
    }

    // Same 404 an unknown id gets: an agency must not be able to tell the
    // difference between "no such wedding" and "someone else's wedding".
    throw new NotFoundException('Wedding not found');
  }

  /** Access plus the requirement that the caller can buy and cancel packages. */
  async requireBillingAccess(user: PlatformPrincipal, tenantId: string): Promise<TenantAccess> {
    const access = await this.requireAccess(user, tenantId);
    if (!access.canManageBilling) {
      throw new ForbiddenException('Only the account that owns this wedding can change its package');
    }
    return access;
  }

  /** Couples may buy packages without gaining organiser team-management rights. */
  async requirePurchaseAccess(user: PlatformPrincipal, tenantId: string): Promise<TenantAccess> {
    const access = await this.requireAccess(user, tenantId);
    if (access.canManageBilling) return access;
    const membership = await this.find(tenantId, user.id);
    if (user.role !== PlatformRole.Client || membership?.role !== TenantMemberRole.ClientOwner) {
      throw new ForbiddenException('Only the couple account owner or organiser can purchase a package');
    }
    return access;
  }

  /** Every wedding this account reaches through a membership. */
  listForUser(userId: string) {
    return this.members.find({ where: { userId }, order: { createdAt: 'DESC' } });
  }

  /** The weddings behind those memberships, resolved in one query. */
  async tenantsForUser(userId: string): Promise<TenantEntity[]> {
    const memberships = await this.listForUser(userId);
    if (!memberships.length) return [];
    return this.tenants.find({ where: { id: In(memberships.map((row) => row.tenantId)) } });
  }

  listForTenant(tenantId: string) {
    return this.members.find({ where: { tenantId }, order: { createdAt: 'ASC' } });
  }

  find(tenantId: string, userId: string) {
    return this.members.findOne({ where: { tenantId, userId } });
  }

  /**
   * Adds or re-permissions a member. Upsert rather than insert because the
   * organiser changing what their client may edit is the common case, and a
   * second row for the same person would make "what can they do?" ambiguous.
   */
  async upsert(input: {
    tenantId: string;
    userId: string;
    role: TenantMemberRole;
    permissions: string[] | null;
    invitedByUserId?: string | null;
  }) {
    const existing = await this.find(input.tenantId, input.userId);
    if (existing) {
      existing.role = input.role;
      existing.permissions = input.permissions;
      return this.members.save(existing);
    }
    return this.members.save(
      this.members.create({
        tenantId: input.tenantId,
        userId: input.userId,
        role: input.role,
        permissions: input.permissions,
        invitedByUserId: input.invitedByUserId ?? null,
      }),
    );
  }

  async remove(tenantId: string, userId: string) {
    await this.members.delete({ tenantId, userId });
  }
}
