import { PartnerCreditsService } from '../partners/partner-credits.service';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import sharp from 'sharp';
import { StaffJobRole } from './staff-job-role';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { join } from 'path';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { In, IsNull, Repository } from 'typeorm';
import { UserRole } from '../../common/enums';
import {
  AccessCodeEntity,
  FamilyMemberEntity,
  GalleryItemEntity,
  PaymentMethodEntity,
  WeddingConfigEntity,
  WeddingEventEntity,
} from '../../database/entities';
import { PlatformAuthService } from '../auth/platform-auth.service';
import { clientInviteEmail, joinedWeddingEmail, staffInviteEmail } from '../mail/mail.templates';
import { MailService } from '../mail/mail.service';
import type { PlatformPrincipal } from '../auth/platform-user.decorator';
import { SubscriptionsService } from '../billing/subscriptions.service';
import {
  OrganizationEntity,
  PlatformUserEntity,
  SubscriptionEntity,
  TenantEntity,
  TenantInviteEntity,
  TenantMemberEntity,
} from '../entities';
import { PlatformRole, TenantMemberRole, TenantStatus } from '../platform.enums';
import { MembershipService } from '../tenancy/membership.service';
import { SiteProvisioningService } from '../tenancy/site-provisioning.service';
import { TenantService } from '../tenancy/tenant.service';
import {
  AcceptInviteDto,
  ClientAccessDto,
  CreateWeddingDto,
  InviteClientDto,
  InviteStaffDto,
  UpdateOrganizationDto,
  UpdateWeddingDto,
} from './organizations.dto';

const BCRYPT_COST = 12;
/** Long enough for a couple to get around to it, short enough to expire. */
const INVITE_TTL_DAYS = 30;

/** Hash an invitation token the same way going in and coming back. */
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * The organiser's side of the product: a business, the weddings it runs, and
 * the client accounts attached to each one.
 *
 * Everything here is scoped through MembershipService rather than by trusting
 * a tenant id off the request, so an organiser can only ever act on weddings
 * their own organisation owns.
 */
@Injectable()
export class OrganizationsService {
  constructor(
    @InjectRepository(OrganizationEntity) private readonly organizations: Repository<OrganizationEntity>,
    @InjectRepository(TenantEntity) private readonly tenants: Repository<TenantEntity>,
    @InjectRepository(PlatformUserEntity) private readonly users: Repository<PlatformUserEntity>,
    @InjectRepository(TenantMemberEntity) private readonly members: Repository<TenantMemberEntity>,
    @InjectRepository(TenantInviteEntity) private readonly invites: Repository<TenantInviteEntity>,
    @InjectRepository(SubscriptionEntity) private readonly subscriptionRepo: Repository<SubscriptionEntity>,
    @InjectRepository(AccessCodeEntity) private readonly accessCodes: Repository<AccessCodeEntity>,
    @InjectRepository(WeddingConfigEntity) private readonly weddingConfig: Repository<WeddingConfigEntity>,
    @InjectRepository(WeddingEventEntity) private readonly events: Repository<WeddingEventEntity>,
    @InjectRepository(FamilyMemberEntity) private readonly family: Repository<FamilyMemberEntity>,
    @InjectRepository(GalleryItemEntity) private readonly gallery: Repository<GalleryItemEntity>,
    @InjectRepository(PaymentMethodEntity) private readonly paymentMethods: Repository<PaymentMethodEntity>,
    private readonly tenantService: TenantService,
    private readonly provisioning: SiteProvisioningService,
    private readonly membership: MembershipService,
    private readonly subscriptions: SubscriptionsService,
    private readonly auth: PlatformAuthService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
    private readonly partnerCredits: PartnerCreditsService,
  ) {}

  private get appUrl(): string {
    return (this.config.get<string>('APP_URL') ?? 'http://localhost:3000').replace(/\/$/, '');
  }

  // --- the organisation ------------------------------------------------------

  /** The caller's business, or a clear error if they are not an organiser. */
  async requireOrganization(user: PlatformPrincipal): Promise<OrganizationEntity> {
    if (!user.organizationId) {
      throw new ForbiddenException('This account is not a wedding organiser account');
    }
    const organization = await this.organizations.findOne({ where: { id: user.organizationId } });
    if (!organization) throw new NotFoundException('Organiser account not found');
    if (organization.status === TenantStatus.Suspended) {
      throw new ForbiddenException('This organiser account is suspended');
    }
    return organization;
  }

  async partnerSummary(user: PlatformPrincipal) {
    const organization = await this.requireOrganization(user);
    return this.partnerCredits.summary(organization.id);
  }

  /** Only the owner may rename the business or move where receipts go. */
  private requireOwner(user: PlatformPrincipal) {
    if (user.role !== PlatformRole.OrganizerOwner) {
      throw new ForbiddenException('Only the organiser account owner can do this');
    }
  }

  async replaceLogo(user: PlatformPrincipal, file?: Express.Multer.File) {
    this.requireOwner(user);
    const organization = await this.requireOrganization(user);
    if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      throw new BadRequestException('Choose a PNG, JPEG or WebP logo, up to 5 MB');
    }
    let image: Buffer;
    try {
      image = await sharp(file.buffer, { limitInputPixels: 25_000_000 })
        .rotate().resize(512, 512, { fit: 'inside', withoutEnlargement: true }).webp().toBuffer();
    } catch {
      throw new BadRequestException('That logo could not be read. Choose a PNG, JPEG or WebP image.');
    }
    const filename = `${Date.now()}-${randomUUID()}-logo.webp`;
    const path = join(process.cwd(), 'uploads', filename);
    await mkdir(join(process.cwd(), 'uploads'), { recursive: true });
    await writeFile(path, image);
    organization.logoUrl = `/uploads/${filename}`;
    try { await this.organizations.save(organization); }
    catch (error) { await unlink(path).catch(() => undefined); throw error; }
    return { logoUrl: organization.logoUrl };
  }

  async resetLogo(user: PlatformPrincipal) {
    this.requireOwner(user);
    const organization = await this.requireOrganization(user);
    organization.logoUrl = null;
    await this.organizations.save(organization);
    return { logoUrl: null };
  }

  async updateOrganization(user: PlatformPrincipal, dto: UpdateOrganizationDto) {
    this.requireOwner(user);
    const organization = await this.requireOrganization(user);
    if (dto.name) organization.name = dto.name.trim();
    if (dto.billingEmail) organization.billingEmail = dto.billingEmail.trim().toLowerCase();
    return this.organizations.save(organization);
  }

  // --- the weddings ----------------------------------------------------------

  /**
   * Every wedding the organiser can see, with its package, guest code and
   * client in one response.
   *
   * Built from four batched queries rather than a loop over the weddings: an
   * agency with sixty clients would otherwise make several hundred round trips
   * to render one list. Owners see the whole organisation; staff see only the
   * weddings they were put on.
   */
  async listWeddings(user: PlatformPrincipal) {
    const organization = await this.requireOrganization(user);
    const owned =
      user.role === PlatformRole.OrganizerOwner
        ? await this.tenantService.listForOrganization(organization.id)
        : (await this.membership.tenantsForUser(user.id)).filter(
            (tenant) => tenant.organizationId === organization.id,
          );
    if (!owned.length) return [];

    const ids = owned.map((tenant) => tenant.id);
    const [subscriptions, guestCodes, memberships, setupByTenant] = await Promise.all([
      this.subscriptionRepo.find({ where: { tenantId: In(ids) }, order: { createdAt: 'DESC' } }),
      this.accessCodes.find({ where: { tenantId: In(ids), role: UserRole.Guest } }),
      this.members.find({ where: { tenantId: In(ids) } }),
      // Batched across the whole list — see setupStateMany.
      this.setupStateMany(ids),
    ]);
    const clientIds = [...new Set(memberships.map((row) => row.userId))];
    const clients = clientIds.length ? await this.users.find({ where: { id: In(clientIds) } }) : [];
    const clientById = new Map(clients.map((row) => [row.id, row]));

    // Newest-first per tenant, then the same "which row counts" rule the API
    // gate uses — the newest row can be an abandoned checkout, and showing a
    // live wedding as "Awaiting payment" would send an organiser chasing a
    // payment their client does not owe.
    const rowsByTenant = new Map<string, SubscriptionEntity[]>();
    for (const row of subscriptions) {
      rowsByTenant.set(row.tenantId, [...(rowsByTenant.get(row.tenantId) ?? []), row]);
    }
    const liveSubscription = new Map<string, SubscriptionEntity>();
    for (const [id, rows] of rowsByTenant) {
      const live = SubscriptionsService.pickEffective(rows);
      if (live) liveSubscription.set(id, live);
    }
    const guestCodeByTenant = new Map(guestCodes.map((row) => [row.tenantId ?? '', row.code]));
    const membersByTenant = new Map<string, TenantMemberEntity[]>();
    for (const row of memberships) {
      membersByTenant.set(row.tenantId, [...(membersByTenant.get(row.tenantId) ?? []), row]);
    }

    return owned.map((tenant) => {
      const client = (membersByTenant.get(tenant.id) ?? []).find(
        (row) => row.role === TenantMemberRole.ClientOwner,
      );
      return {
        ...this.publicWedding(tenant),
        guestCode: guestCodeByTenant.get(tenant.id) ?? null,
        /** How much of this wedding's site has real content in it yet. */
        setup: setupByTenant.get(tenant.id) ?? null,
        plan: this.publicPlan(liveSubscription.get(tenant.id) ?? null),
        client: client
          ? {
              userId: client.userId,
              email: clientById.get(client.userId)?.email ?? null,
              fullName: clientById.get(client.userId)?.fullName ?? null,
              access: this.accessLabel(this.normalizePermissions(client.permissions)),
              permissions: this.normalizePermissions(client.permissions),
            }
          : null,
        memberCount: (membersByTenant.get(tenant.id) ?? []).length,
      };
    });
  }

  /**
   * Creates a wedding for a client: a workspace, its opening wedding details,
   * a trial so the organiser can build the site before the package is paid
   * for, and the site logins that make the dashboard reachable.
   *
   * The organiser's own platform password becomes the site admin password, so
   * they have one password across every wedding they run rather than one per
   * client.
   */
  async createWedding(user: PlatformPrincipal, dto: CreateWeddingDto) {
    const organization = await this.requireOrganization(user);
    this.requireOwner(user);

    const bride = dto.brideName.trim();
    const groom = dto.groomName.trim();
    const displayName = dto.displayName?.trim() || `${bride} & ${groom}`;
    const clientEmail = dto.clientEmail?.trim().toLowerCase() || null;

    return this.partnerCredits.createWedding(organization.id, async manager => {
      const tenant = await this.tenantService.create({
        name: displayName,
        slug: await this.tenantService.uniqueSlug(displayName),
        // Workspace notices go to the organiser; each payment records its own payer.
        ownerEmail: organization.billingEmail ?? user.email,
        organizationId: organization.id,
        clientEmail,
        weddingDate: dto.weddingDate ?? null,
      }, manager);

      await manager.getRepository(WeddingConfigEntity).save(
        this.weddingConfig.create({
          tenantId: tenant.id,
          brideName: bride,
          groomName: groom,
          weddingDate: dto.weddingDate,
          venueName: dto.venueName?.trim(),
          venueAddress: dto.venueAddress?.trim(),
        }),
      );

      // A trial rather than nothing: the organiser needs a working site to show
      // the client before anyone is asked to pay for it.
      await this.subscriptions.startTrial(tenant.id, manager);

      // The organiser's own password becomes the site admin password. An empty
      // hash would create a login that can never succeed and never say why, so
      // a missing account row stops the whole thing rather than shipping one.
      const owner = await manager.getRepository(PlatformUserEntity).findOne({ where: { id: user.id } });
      if (!owner?.passwordHash) {
        throw new NotFoundException('Your account could not be loaded — sign in again and retry');
      }
      const { guestCode } = await this.provisioning.provisionWeddingLogins(tenant, owner.passwordHash, user.id, manager);

      return { tenantId: tenant.id, result: {
        ...this.publicWedding(tenant),
        guestCode,
        plan: this.publicPlan(await manager.getRepository(SubscriptionEntity).findOne({ where: { tenantId: tenant.id } })),
        client: null,
        memberCount: 0,
      } };
    });
  }

  /** One wedding, with its people, its package history and its open invites. */
  async weddingDetail(user: PlatformPrincipal, tenantId: string) {
    const access = await this.membership.requireAccess(user, tenantId);
    const tenant = access.tenant;
    const [entitlement, guestCode, memberships, openInvites, subscriptionHistory, setup] = await Promise.all([
      this.subscriptions.entitlement(tenant.id),
      this.provisioning.guestCodeFor(tenant),
      this.membership.listForTenant(tenant.id),
      this.invites.find({ where: { tenantId: tenant.id, acceptedAt: IsNull() }, order: { createdAt: 'DESC' } }),
      access.canManageBilling ? this.subscriptions.history(tenant.id) : Promise.resolve([]),
      this.setupState(tenant.id),
    ]);
    const userIds = memberships.map((row) => row.userId);
    const people = userIds.length ? await this.users.find({ where: { id: In(userIds) } }) : [];
    const byId = new Map(people.map((row) => [row.id, row]));

    return {
      wedding: this.publicWedding(tenant),
      guestCode,
      entitlement,
      /** Which parts of the site have real content in them yet. */
      setup,
      canManageBilling: access.canManageBilling,
      /** What the *caller* may edit here — null means every section. */
      permissions: access.permissions,
      members: memberships.map((row) => ({
        userId: row.userId,
        email: byId.get(row.userId)?.email ?? null,
        fullName: byId.get(row.userId)?.fullName ?? null,
        role: row.role,
        access: this.accessLabel(this.normalizePermissions(row.permissions)),
        permissions: this.normalizePermissions(row.permissions),
        lastLoginAt: byId.get(row.userId)?.lastLoginAt ?? null,
      })),
      invites: openInvites
        .filter((invite) => !invite.acceptedAt)
        .map((invite) => ({
          id: invite.id,
          email: invite.email,
          role: invite.role,
          access: this.accessLabel(this.normalizePermissions(invite.permissions)),
          expiresAt: invite.expiresAt,
          createdAt: invite.createdAt,
        })),
      subscriptions: subscriptionHistory,
    };
  }

  /**
   * How much of a wedding site is actually filled in.
   *
   * Every section is judged by the content a guest would see, not by whether
   * a row exists: a `wedding_config` row is created the moment the wedding is,
   * so "has a config" would report the site as set up before anyone had typed
   * a thing.
   *
   * Five counts and one config read, all in parallel — this sits on the
   * organiser's wedding page, which already makes several round trips, and
   * must not turn into one query per section.
   */
  private async setupState(tenantId: string) {
    return (await this.setupStateMany([tenantId])).get(tenantId)!;
  }

  /**
   * The same read for a whole list of weddings.
   *
   * Five grouped queries for the entire organisation rather than five per
   * wedding: an agency with sixty clients would otherwise make three hundred
   * round trips to draw one list of progress bars.
   */
  private async setupStateMany(tenantIds: string[]) {
    const result = new Map<string, Awaited<ReturnType<typeof this.buildSetup>>>();
    if (!tenantIds.length) return result;

    const countBy = async (repo: { createQueryBuilder: (alias: string) => never }, alias: string) => {
      const rows = await (repo as unknown as Repository<{ tenantId: string }>)
        .createQueryBuilder('r')
        .select('r.tenantId', 'tenantId')
        .addSelect('COUNT(*)', 'count')
        .where('r.tenantId IN (:...tenantIds)', { tenantIds })
        .groupBy('r.tenantId')
        .getRawMany<{ tenantId: string; count: string }>()
        .catch(() => []);
      void alias;
      return new Map(rows.map((row) => [row.tenantId, Number(row.count)]));
    };

    const [configs, events, family, gallery, gifts] = await Promise.all([
      this.weddingConfig.find({ where: { tenantId: In(tenantIds) } }).catch(() => []),
      countBy(this.events as never, 'events'),
      countBy(this.family as never, 'family'),
      countBy(this.gallery as never, 'gallery'),
      countBy(this.paymentMethods as never, 'gifts'),
    ]);
    const configByTenant = new Map(configs.map((config) => [config.tenantId ?? '', config]));

    for (const tenantId of tenantIds) {
      result.set(
        tenantId,
        this.buildSetup({
          config: configByTenant.get(tenantId) ?? null,
          events: events.get(tenantId) ?? 0,
          family: family.get(tenantId) ?? 0,
          gallery: gallery.get(tenantId) ?? 0,
          gifts: gifts.get(tenantId) ?? 0,
        }),
      );
    }
    return result;
  }

  /** The judgement itself, in one place so list and detail never disagree. */
  private buildSetup(input: {
    config: WeddingConfigEntity | null;
    events: number;
    family: number;
    gallery: number;
    gifts: number;
  }) {
    const { config, events, family, gallery, gifts } = input;
    const filled = (value?: string | null) => !!value?.trim();

    const sections = [
      { key: 'names', label: 'Names', ready: filled(config?.brideName) && filled(config?.groomName) },
      { key: 'schedule', label: 'Schedule', ready: events > 0 },
      { key: 'family', label: 'Family', ready: family > 0 },
      { key: 'gallery', label: 'Gallery', ready: gallery > 0 },
      // A gift link on the config counts too — not every couple adds a full
      // payment method, and plenty just paste one link.
      { key: 'gifts', label: 'Gifts', ready: gifts > 0 || filled(config?.giftUrl) },
      { key: 'stream', label: 'Live stream', ready: filled(config?.streamUrl) },
      // Any one of these is enough for a guest to know how to get there.
      {
        key: 'travel',
        label: 'Travel',
        ready: filled(config?.venueAddress) || filled(config?.mapUrl) || filled(config?.transportDescription),
      },
    ];

    return {
      ready: sections.filter((section) => section.ready).length,
      total: sections.length,
      sections,
    };
  }

  async updateWedding(user: PlatformPrincipal, tenantId: string, dto: UpdateWeddingDto) {
    const access = await this.membership.requireBillingAccess(user, tenantId);
    const patch: Parameters<TenantService['update']>[1] = {};
    if (dto.name) patch.name = dto.name.trim();
    if (dto.weddingDate) patch.weddingDate = dto.weddingDate;
    if (dto.clientEmail) patch.clientEmail = dto.clientEmail.trim().toLowerCase();
    const tenant = await this.tenantService.update(access.tenant.id, patch);
    return this.publicWedding(tenant);
  }

  /**
   * Takes a wedding offline without destroying it. Deliberately not a delete:
   * an organiser removing last year's client must not be able to wipe the
   * couple's photos, so permanent deletion stays with the platform owner.
   */
  async setWeddingStatus(user: PlatformPrincipal, tenantId: string, status: TenantStatus) {
    await this.membership.requireBillingAccess(user, tenantId);
    this.requireOwner(user);
    return this.publicWedding(await this.tenantService.setStatus(tenantId, status));
  }

  // --- the client's account --------------------------------------------------

  /**
   * Invites the couple to their own account on their own wedding.
   *
   * Returns the link as well as sending it: organisers routinely hand the
   * couple their login over WhatsApp, and an invitation that only exists in an
   * email we may not be configured to send would strand them.
   */
  async inviteClient(user: PlatformPrincipal, tenantId: string, dto: InviteClientDto) {
    const access = await this.membership.requireBillingAccess(user, tenantId);
    const email = dto.email.trim().toLowerCase();
    const permissions = this.permissionsFor(dto.access);
    const role = dto.role ?? TenantMemberRole.ClientOwner;

    // Someone who already has an account is joined straight to the wedding —
    // making them accept an invitation to set a password they already have
    // would be a dead end.
    const existing = await this.users.findOne({ where: { email } });
    // Assigning someone as team means assigning an existing colleague. Letting
    // an unknown address in this way would create a "staff" account that
    // belongs to no business — able to work on one wedding, invisible on the
    // team page, and impossible to remove from there.
    if (!existing && role === TenantMemberRole.OrganizerStaff) {
      throw new BadRequestException(
        'Invite them to your team first, then add them to this wedding',
      );
    }
    if (existing) {
      if (existing.organizationId && existing.organizationId !== access.tenant.organizationId) {
        throw new ConflictException('That email already belongs to another organiser account');
      }
      if (role === TenantMemberRole.OrganizerStaff && existing.organizationId !== access.tenant.organizationId) {
        throw new BadRequestException('That person is not on your team');
      }
      await this.joinExistingUser(existing, access.tenant, role, permissions, user.id);
      const notice = await this.mail.send(
        joinedWeddingEmail({ to: email, weddingName: access.tenant.name, appUrl: this.appUrl }),
      );
      return {
        joined: true,
        email,
        inviteUrl: null as string | null,
        expiresAt: null as Date | null,
        emailed: notice.sent,
      };
    }

    // A single-use secret: the link carries the token, the database keeps only
    // its hash, so a database leak cannot be replayed into client accounts.
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000);
    // One open invitation per address per wedding — re-inviting replaces the
    // old link rather than leaving two working ones.
    await this.invites.delete({ tenantId: access.tenant.id, email, acceptedAt: IsNull() });
    await this.invites.save(
      this.invites.create({
        tenantId: access.tenant.id,
        email,
        tokenHash: hashToken(token),
        role,
        permissions,
        invitedByUserId: user.id,
        expiresAt,
      }),
    );
    if (!access.tenant.clientEmail) {
      await this.tenantService.update(access.tenant.id, { clientEmail: email });
    }

    const inviteUrl = `${this.appUrl}/invite/${token}`;
    const organization = access.tenant.organizationId
      ? await this.organizations.findOne({ where: { id: access.tenant.organizationId } })
      : null;
    // Best-effort: the link is returned either way, so a mail provider that is
    // missing, throttled or down never leaves an organiser unable to hand the
    // couple their account.
    const delivery = await this.mail.send(
      clientInviteEmail({
        to: email,
        weddingName: access.tenant.name,
        organizerName: organization?.name ?? null,
        inviteUrl,
        expiresAt,
      }),
    );
    return { joined: false, email, inviteUrl, expiresAt, emailed: delivery.sent };
  }

  // --- the organiser's team --------------------------------------------------

  /**
   * Everyone in the business, with the weddings each of them is on. Owners see
   * the team; staff have no reason to manage each other.
   */
  async listStaff(user: PlatformPrincipal) {
    this.requireOwner(user);
    const organization = await this.requireOrganization(user);
    const [people, openInvites] = await Promise.all([
      this.users.find({ where: { organizationId: organization.id }, order: { createdAt: 'ASC' } }),
      this.invites.find({
        where: { organizationId: organization.id, acceptedAt: IsNull() },
        order: { createdAt: 'DESC' },
      }),
    ]);
    const staffIds = people.map((person) => person.id);
    const memberships = staffIds.length ? await this.members.find({ where: { userId: In(staffIds) } }) : [];
    const tenantIds = [...new Set(memberships.map((row) => row.tenantId))];
    const weddings = tenantIds.length ? await this.tenants.find({ where: { id: In(tenantIds) } }) : [];
    const weddingById = new Map(weddings.map((row) => [row.id, row]));

    const allOrgWeddings = await this.tenantService.listForOrganization(organization.id);

    return {
      availableWeddings: allOrgWeddings.map((w) => ({
        id: w.id,
        name: w.name,
      })),
      members: people.map((person) => ({
        id: person.id,
        email: person.email,
        fullName: person.fullName,
        role: person.role,
        jobRole: person.jobRole ?? StaffJobRole.Other,
        active: person.active,
        lastLoginAt: person.lastLoginAt ?? null,
        createdAt: person.createdAt,
        weddings: memberships
          .filter((row) => row.userId === person.id)
          .map((row) => ({
            id: row.tenantId,
            name: weddingById.get(row.tenantId)?.name ?? 'Unknown wedding',
            access: this.accessLabel(this.normalizePermissions(row.permissions)),
          })),
      })),
      invites: openInvites.map((invite) => ({
        jobRole: invite.jobRole ?? StaffJobRole.Other,
        id: invite.id,
        email: invite.email,
        expiresAt: invite.expiresAt,
        createdAt: invite.createdAt,
      })),
    };
  }

  /**
   * Invites somebody onto the organiser's team. They join the business first
   * and are put on individual weddings afterwards — an agency hiring a
   * photographer does not thereby hand them every client they have ever had.
   */
  async inviteStaff(user: PlatformPrincipal, dto: InviteStaffDto) {
    this.requireOwner(user);
    const organization = await this.requireOrganization(user);
    const email = dto.email.trim().toLowerCase();

    const existing = await this.users.findOne({ where: { email } });
    if (existing) {
      if (existing.organizationId === organization.id) {
        throw new ConflictException('That person is already on your team');
      }
      throw new ConflictException('That email already has an account — use a different address');
    }

    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000);
    const resolvedRole = this.resolveJobRole(dto.jobRole, dto.customJobRole);
    await this.invites.delete({ organizationId: organization.id, email, acceptedAt: IsNull() });
    await this.invites.save(
      this.invites.create({
        tenantId: null,
        organizationId: organization.id,
        email,
        tokenHash: hashToken(token),
        role: TenantMemberRole.OrganizerStaff,
        jobRole: resolvedRole,
        // Team members are given access one wedding at a time, so an
        // organisation invitation carries no site permissions of its own.
        permissions: null,
        invitedByUserId: user.id,
        expiresAt,
      }),
    );

    const inviteUrl = `${this.appUrl}/invite/${token}`;
    const inviter = await this.users.findOne({ where: { id: user.id } });
    const delivery = await this.mail.send(
      staffInviteEmail({
        to: email,
        organizationName: organization.name,
        inviterName: inviter?.fullName ?? null,
        inviteUrl,
        expiresAt,
      }),
    );
    return { email, inviteUrl, expiresAt, emailed: delivery.sent };
  }

  /** Resolves either a preset StaffJobRole or a custom role label (when "Other" is chosen). */
  private resolveJobRole(jobRole?: string | null, customJobRole?: string | null): string {
    const custom = customJobRole?.trim();
    if (custom) {
      if (custom.length < 2 || custom.length > 80) {
        throw new BadRequestException('Enter a custom role of 2 to 80 characters');
      }
      return custom;
    }
    const raw = jobRole?.trim();
    if (!raw) return StaffJobRole.Other;
    if ((Object.values(StaffJobRole) as string[]).includes(raw)) {
      return raw;
    }
    if (raw.length < 2 || raw.length > 80) {
      throw new BadRequestException('Enter a custom role of 2 to 80 characters');
    }
    return raw;
  }

  /** Updates the staff job label without changing wedding permissions. */
  async updateStaffJobRole(user: PlatformPrincipal, staffUserId: string, jobRole: string, customJobRole?: string) {
    this.requireOwner(user);
    const organization = await this.requireOrganization(user);
    const person = await this.users.findOne({ where: { id: staffUserId, organizationId: organization.id } });
    if (!person || person.role !== PlatformRole.OrganizerStaff) {
      throw new NotFoundException('That person is not a team member in your business');
    }
    person.jobRole = this.resolveJobRole(jobRole, customJobRole);
    await this.users.save(person);
    return { id: person.id, jobRole: person.jobRole };
  }

  /**
   * Takes somebody off the team. Their memberships go with them, so the
   * removal reaches every wedding they were on rather than leaving live logins
   * behind on a handful of client sites.
   */
  async removeStaff(user: PlatformPrincipal, staffUserId: string) {
    this.requireOwner(user);
    const organization = await this.requireOrganization(user);
    const person = await this.users.findOne({ where: { id: staffUserId } });
    if (!person || person.organizationId !== organization.id) {
      throw new NotFoundException('That person is not on your team');
    }
    if (person.id === user.id) {
      throw new BadRequestException('You cannot remove yourself from your own business');
    }
    for (const membership of await this.membership.listForUser(person.id)) {
      await this.membership.remove(membership.tenantId, person.id);
    }
    await this.accessCodes.delete({ platformUserId: person.id });
    person.organizationId = null;
    person.active = false;
    // Ends any session the token was still good for.
    person.tokenVersion += 1;
    await this.users.save(person);
    return { removed: true };
  }

  
  async assignStaffWeddings(
    user: PlatformPrincipal,
    staffUserId: string,
    weddingIds: string[],
  ) {
    this.requireOwner(user);
    const organization = await this.requireOrganization(user);
    const person = await this.users.findOne({ where: { id: staffUserId } });
    if (!person || person.organizationId !== organization.id) {
      throw new NotFoundException('That person is not on your team');
    }

    const orgWeddings = await this.tenantService.listForOrganization(organization.id);
    const validWeddingIds = new Set(orgWeddings.map((w) => w.id));

    for (const wId of weddingIds) {
      if (!validWeddingIds.has(wId)) {
        throw new BadRequestException('One or more selected weddings do not belong to your organization');
      }
    }

    const currentMemberships = await this.membership.listForUser(person.id);
    const currentOrgMemberships = currentMemberships.filter((m) => validWeddingIds.has(m.tenantId));
    const currentWeddingIds = new Set(currentOrgMemberships.map((m) => m.tenantId));

    for (const m of currentOrgMemberships) {
      if (!weddingIds.includes(m.tenantId)) {
        await this.membership.remove(m.tenantId, person.id);
        await this.accessCodes.delete({ tenantId: m.tenantId, platformUserId: person.id });
      }
    }

    const targetWeddingMap = new Map(orgWeddings.map((w) => [w.id, w]));
    for (const wId of weddingIds) {
      if (!currentWeddingIds.has(wId)) {
        const tenant = targetWeddingMap.get(wId)!;
        await this.joinExistingUser(
          person,
          tenant,
          TenantMemberRole.OrganizerStaff,
          null,
          user.id,
        );
      }
    }

    return this.listStaff(user);
  }

  async assignStaffSingleWedding(
    user: PlatformPrincipal,
    staffUserId: string,
    weddingId: string,
    action: 'assign' | 'unassign',
  ) {
    this.requireOwner(user);
    const organization = await this.requireOrganization(user);
    const person = await this.users.findOne({ where: { id: staffUserId } });
    if (!person || person.organizationId !== organization.id) {
      throw new NotFoundException('That person is not on your team');
    }

    const tenant = await this.tenants.findOne({ where: { id: weddingId, organizationId: organization.id } });
    if (!tenant) {
      throw new NotFoundException('Wedding not found in your organization');
    }

    if (action === 'unassign') {
      await this.membership.remove(weddingId, person.id);
      await this.accessCodes.delete({ tenantId: weddingId, platformUserId: person.id });
    } else {
      await this.joinExistingUser(
        person,
        tenant,
        TenantMemberRole.OrganizerStaff,
        null,
        user.id,
      );
    }

    return this.listStaff(user);
  }

  /** Joins an account that already exists to a wedding, logins and all. */
  private async joinExistingUser(
    account: PlatformUserEntity,
    tenant: TenantEntity,
    role: TenantMemberRole,
    permissions: string[] | null,
    invitedByUserId: string,
  ) {
    await this.membership.upsert({
      tenantId: tenant.id,
      userId: account.id,
      role,
      permissions,
      invitedByUserId,
    });
    await this.provisioning.upsertMemberSiteLogin({
      tenant,
      platformUserId: account.id,
      label: `${tenant.slug}-${role === TenantMemberRole.ClientOwner ? 'client' : 'member'}-${account.id.slice(0, 6)}`,
      passwordHash: account.passwordHash,
      permissions,
    });
    if (role === TenantMemberRole.ClientOwner || role === TenantMemberRole.ClientMember) {
      await this.partnerCredits.startCoupleTrial(tenant.id);
    }
  }

  /**
   * What an invitation is for, before the recipient has an account. Says as
   * little as it can get away with: an address that guesses tokens learns a
   * first name and a wedding name, and nothing about anybody's billing.
   */
  async previewInvite(token: string) {
    const invite = await this.requireOpenInvite(token);

    if (invite.organizationId) {
      const organization = await this.organizations.findOne({ where: { id: invite.organizationId } });
      return {
        kind: 'staff' as const,
        jobRole: invite.jobRole ?? StaffJobRole.Other,
        email: invite.email,
        weddingName: null,
        organizerName: organization?.name ?? null,
        organizerLogo: organization?.logoUrl ?? null,
        access: 'full' as const,
        expiresAt: invite.expiresAt,
      };
    }

    const tenant = invite.tenantId ? await this.tenants.findOne({ where: { id: invite.tenantId } }) : null;
    const organization = tenant?.organizationId
      ? await this.organizations.findOne({ where: { id: tenant.organizationId } })
      : null;
    return {
      kind: 'client' as const,
      email: invite.email,
      weddingName: tenant?.name ?? 'your wedding',
      organizerName: organization?.name ?? null,
      organizerLogo: organization?.logoUrl ?? null,
      access: this.accessLabel(this.normalizePermissions(invite.permissions)),
      expiresAt: invite.expiresAt,
    };
  }

  /**
   * Turns an invitation into a real account: a platform login for the couple,
   * their membership of the wedding, and the site login that lets the same
   * password open the wedding dashboard.
   */
  async acceptInvite(token: string, dto: AcceptInviteDto) {
    const invite = await this.requireOpenInvite(token);
    if (await this.users.findOne({ where: { email: invite.email } })) {
      throw new ConflictException('An account with that email already exists — sign in instead');
    }
    if (invite.organizationId) return this.acceptStaffInvite(invite, dto);

    const tenant = invite.tenantId ? await this.tenants.findOne({ where: { id: invite.tenantId } }) : null;
    if (!tenant) throw new NotFoundException('That wedding no longer exists');

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_COST);
    const account = await this.users.save(
      this.users.create({
        email: invite.email,
        fullName: dto.fullName.trim(),
        passwordHash,
        role: PlatformRole.Client,
        // A client owns no workspace: the wedding reaches them through the
        // membership below, which is what carries their permissions.
        tenantId: null,
        organizationId: null,
        active: true,
      }),
    );
    await this.membership.upsert({
      tenantId: tenant.id,
      userId: account.id,
      role: invite.role,
      permissions: this.normalizePermissions(invite.permissions),
      invitedByUserId: invite.invitedByUserId ?? null,
    });
    await this.provisioning.upsertMemberSiteLogin({
      tenant,
      platformUserId: account.id,
      label: `${tenant.slug}-client-${account.id.slice(0, 6)}`,
      passwordHash,
      permissions: this.normalizePermissions(invite.permissions),
    });

    await this.partnerCredits.startCoupleTrial(tenant.id);
    invite.acceptedAt = new Date();
    await this.invites.save(invite);

    return {
      ...(await this.auth.issueToken(account)),
      tenant: { id: tenant.id, name: tenant.name, slug: tenant.slug, status: tenant.status },
      organization: null,
    };
  }

  /**
   * The team half of acceptance: an account inside the business, with no
   * wedding attached. Staff are put on weddings individually afterwards, so a
   * new hire starts able to see nothing at all rather than everything.
   */
  private async acceptStaffInvite(invite: TenantInviteEntity, dto: AcceptInviteDto) {
    const organization = await this.organizations.findOne({ where: { id: invite.organizationId! } });
    if (!organization) throw new NotFoundException('That organiser account no longer exists');

    const account = await this.users.save(
      this.users.create({
        email: invite.email,
        fullName: dto.fullName.trim(),
        passwordHash: await bcrypt.hash(dto.password, BCRYPT_COST),
        role: PlatformRole.OrganizerStaff,
        jobRole: invite.jobRole ?? StaffJobRole.Other,
        tenantId: null,
        organizationId: organization.id,
        active: true,
      }),
    );
    invite.acceptedAt = new Date();
    await this.invites.save(invite);

    return {
      ...(await this.auth.issueToken(account)),
      tenant: null,
      organization: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        status: organization.status,
        billingEmail: null,
      },
    };
  }

  /** Changes what a client may edit, on the platform and on the site at once. */
  async setMemberAccess(user: PlatformPrincipal, tenantId: string, memberUserId: string, dto: ClientAccessDto) {
    const access = await this.membership.requireBillingAccess(user, tenantId);
    const membership = await this.membership.find(access.tenant.id, memberUserId);
    if (!membership) throw new NotFoundException('That person is not on this wedding');
    const permissions = this.permissionsFor(dto);
    const account = await this.users.findOne({ where: { id: memberUserId } });
    if (!account) throw new NotFoundException('That account no longer exists');

    await this.membership.upsert({
      tenantId: access.tenant.id,
      userId: memberUserId,
      role: membership.role,
      permissions,
    });
    // The site login has to move with it, or the couple would still hold the
    // dashboard access the organiser just took away.
    await this.provisioning.upsertMemberSiteLogin({
      tenant: access.tenant,
      platformUserId: memberUserId,
      label: `${access.tenant.slug}-client-${memberUserId.slice(0, 6)}`,
      passwordHash: account.passwordHash,
      permissions,
    });
    return { userId: memberUserId, access: this.accessLabel(permissions), permissions };
  }

  /** Removes someone from a wedding, platform membership and site login both. */
  async removeMember(user: PlatformPrincipal, tenantId: string, memberUserId: string) {
    const access = await this.membership.requireBillingAccess(user, tenantId);
    await this.membership.remove(access.tenant.id, memberUserId);
    await this.accessCodes.delete({ tenantId: access.tenant.id, platformUserId: memberUserId });
    return { removed: true };
  }

  async revokeInvite(user: PlatformPrincipal, tenantId: string, inviteId: string) {
    const access = await this.membership.requireBillingAccess(user, tenantId);
    await this.invites.delete({ id: inviteId, tenantId: access.tenant.id });
    return { revoked: true };
  }

  // --- shared shapes ---------------------------------------------------------

  private async requireOpenInvite(token: string): Promise<TenantInviteEntity> {
    const invite = await this.invites.findOne({ where: { tokenHash: hashToken(token) } });
    // One message for missing, used and expired: a probe must not learn which.
    if (!invite || invite.acceptedAt || invite.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException('This invitation link is no longer valid');
    }
    return invite;
  }

  /**
   * TypeORM's `simple-array` hydrates an empty column as `['']`, which would
   * otherwise read as "one unnamed section" when it means read-only. Every
   * stored permission list goes through here on the way out.
   */
  private normalizePermissions(permissions: string[] | null | undefined): string[] | null {
    if (permissions == null) return null;
    return permissions.filter(Boolean);
  }

  /** `null` = every section, `[]` = read-only, otherwise the listed sections. */
  private permissionsFor(access: ClientAccessDto | undefined): string[] | null {
    if (!access || access.level === 'full') return null;
    if (access.level === 'view') return [];
    return access.sections ?? [];
  }

  private accessLabel(permissions: string[] | null): 'full' | 'sections' | 'view' {
    if (permissions === null) return 'full';
    return permissions.length ? 'sections' : 'view';
  }

  private publicWedding(tenant: TenantEntity) {
    return {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      status: tenant.status,
      clientEmail: tenant.clientEmail ?? null,
      weddingDate: tenant.weddingDate ?? null,
      createdAt: tenant.createdAt,
    };
  }

  private publicPlan(subscription: SubscriptionEntity | null) {
    if (!subscription) return null;
    const expired = !!subscription.expiresAt && new Date(subscription.expiresAt).getTime() <= Date.now();
    return {
      key: subscription.planKey,
      billingCycle: subscription.billingCycle,
      status: expired ? 'expired' : subscription.status,
      isTrial: subscription.isTrial,
      expiresAt: subscription.expiresAt,
      amount: subscription.amount,
      currency: subscription.currency,
    };
  }
}
