import { PartnerCreditsService } from '../partners/partner-credits.service';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, Optional, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import { DataSource, Repository } from 'typeorm';
import { UserRole } from '../../common/enums';
import { AccessCodeEntity, WeddingConfigEntity } from '../../database/entities';
import { SubscriptionsService } from '../billing/subscriptions.service';
import {
  LoginEventEntity,
  OrganizationEntity,
  PasswordResetEntity,
  PlatformUserEntity,
  TenantEntity,
} from '../entities';
import { AccountType, PlatformRole, SubscriptionStatus, TenantStatus, TRIAL_DAYS } from '../platform.enums';
import { createHash } from 'crypto';
import { MembershipService } from '../tenancy/membership.service';
import { SiteProvisioningService } from '../tenancy/site-provisioning.service';
import { TenantService } from '../tenancy/tenant.service';
import { AuthCodeService } from './auth-code.service';
import { ChangePasswordDto, DeleteAccountDto, LoginDto, SignupDto } from './platform-auth.dto';
import { deleteTenantData } from '../admin/delete-tenant';
import { MailService } from '../mail/mail.service';
import { NotificationsService } from '../notifications/notifications.service';
import { accountDeletedEmail, welcomeBackRejoinedEmail } from '../mail/mail.templates';
import { PLATFORM_TOKEN_TYPE } from './platform-auth.guard';

const BCRYPT_COST = 12;
/** Short on purpose: a reset link is a live credential sitting in an inbox. */
const RESET_TTL_MINUTES = 60;
/** Long enough that customers are not signed out mid-setup, short enough to
 *  bound the damage of a stolen token — password change revokes it anyway. */
const TOKEN_TTL = '7d';

export type DashboardAccess = {
  /** True when the 2-day free trial has ended and no paid package is active. */
  locked: boolean;
  /** True on the user's first visit to the dashboard while their 2-day free trial is active. */
  showWelcome: boolean;
  isTrial: boolean;
  hasPaidPackage: boolean;
  trialDays: number;
  expiresAt: string | null;
  daysRemaining: number | null;
  hoursRemaining: number | null;
  /** Route where this account buys a package to unlock the dashboard. */
  packageHref: string;
  /** Whether this user can purchase a package (owners can; staff/sub-clients cannot). */
  canPurchase: boolean;
};

@Injectable()
export class PlatformAuthService {
  private readonly logger = new Logger(PlatformAuthService.name);

  constructor(
    @InjectRepository(PlatformUserEntity) private readonly users: Repository<PlatformUserEntity>,
    @InjectRepository(LoginEventEntity) private readonly loginEvents: Repository<LoginEventEntity>,
    @InjectRepository(AccessCodeEntity) private readonly accessCodes: Repository<AccessCodeEntity>,
    @InjectRepository(WeddingConfigEntity) private readonly weddingConfig: Repository<WeddingConfigEntity>,
    @InjectRepository(TenantEntity) private readonly tenantRepo: Repository<TenantEntity>,
    @InjectRepository(OrganizationEntity) private readonly organizations: Repository<OrganizationEntity>,
    @InjectRepository(PasswordResetEntity) private readonly resets: Repository<PasswordResetEntity>,
    private readonly codes: AuthCodeService,
    private readonly tenants: TenantService,
    private readonly provisioning: SiteProvisioningService,
    private readonly memberships: MembershipService,
    private readonly subscriptions: SubscriptionsService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly dataSource: DataSource,
    private readonly partnerCredits: PartnerCreditsService,
    private readonly notifications: NotificationsService,
    @Optional() private readonly mail?: MailService,
  ) {}

  /**
   * Tells the platform's super admins that someone registered. Best effort:
   * a failed notification must never fail the signup itself.
   */
  private announceSignup(kind: 'couple' | 'organizer', details: { userId: string; fullName: string; email: string; name: string; tenantId?: string | null }) {
    const organiser = kind === 'organizer';
    void this.notifications
      .notifySuperAdmins({
        type: organiser ? 'signup_organizer' : 'signup_couple',
        title: organiser ? `New organiser registered: ${details.name}` : `New wedding registered: ${details.name}`,
        body: `${details.fullName} (${details.email}) just created ${organiser ? 'an organiser account' : 'a wedding account with a free trial'}.`,
        tenantId: details.tenantId ?? null,
        dedupeKey: `signup-${details.userId}`,
      })
      .catch((error) => this.logger.warn(`Could not notify super admins of a signup: ${String(error)}`));
  }

  /** Explicitly configured business accounts never overwrite an existing account. */
  async ensureBusinessAccounts() {
    for (const [key, role] of [['SALES', PlatformRole.Sales], ['MARKETING', PlatformRole.Marketing],
      ['FINANCE', PlatformRole.Finance], ['ACCOUNTS', PlatformRole.Accounts]] as const) {
      const email = this.config.get<string>(`PLATFORM_${key}_EMAIL`)?.trim().toLowerCase();
      const password = this.config.get<string>(`PLATFORM_${key}_PASSWORD`);
      if (!email || !password) continue;
      if (password.length < 12) throw new BadRequestException(`${key} password must contain at least 12 characters`);
      const existing = await this.users.findOne({ where: { email } });
      if (existing) {
        if (existing.role !== role) throw new ConflictException(`${key} email belongs to another account role`);
        continue;
      }
      await this.users.save(this.users.create({ email, role, fullName: `${key[0]}${key.slice(1).toLowerCase()} Team`,
        passwordHash: await bcrypt.hash(password, BCRYPT_COST), active: true, tenantId: null, organizationId: null }));
    }
  }

  /** Developer provisioning is explicit and never converts an existing business account. */
  async ensurePlatformDeveloper() {
    const email = this.config.get<string>('PLATFORM_DEVELOPER_EMAIL')?.trim().toLowerCase();
    const password = this.config.get<string>('PLATFORM_DEVELOPER_PASSWORD');
    if (!email || !password) return;
    if (password.length < 12) throw new BadRequestException('Developer password must contain at least 12 characters');
    const existing = await this.users.findOne({ where: { email } });
    if (existing) {
      if (existing.role !== PlatformRole.Developer) throw new ConflictException('Developer email belongs to another account role');
      return;
    }
    await this.users.save(this.users.create({ email, fullName: 'Developer', role: PlatformRole.Developer,
      passwordHash: await bcrypt.hash(password, BCRYPT_COST), tenantId: null, organizationId: null, active: true }));
  }

  /**
   * Creates (or repairs) the platform owner's account from environment
   * variables (falling back to the demo credentials in development). Doing it
   * at boot rather than in a seed script means a fresh deployment has a
   * working super-admin login on first start, and every organiser immediately
   * sees the Super Admin in their default chat contacts.
   */
  async ensurePlatformSuperAdmin() {
    const isProd = this.config.get('NODE_ENV') === 'production';
    const email = (
      this.config.get<string>('PLATFORM_SUPERADMIN_EMAIL')?.trim().toLowerCase() ||
      (!isProd ? 'superadmin@wedding-demo.test' : '')
    );
    const password = (
      this.config.get<string>('PLATFORM_SUPERADMIN_PASSWORD') ||
      (!isProd ? 'SuperAdmin1234' : '')
    );
    if (!email || !password) return;

    const existing = await this.users.findOne({ where: { email } });
    if (existing) {
      if (!(await bcrypt.compare(password, existing.passwordHash))) {
        existing.passwordHash = await bcrypt.hash(password, BCRYPT_COST);
        existing.tokenVersion += 1;
      }
      existing.role = PlatformRole.SuperAdmin;
      existing.active = true;
      await this.users.save(existing);
      return;
    }
    await this.users.save(
      this.users.create({
        email,
        fullName: 'Super Admin',
        passwordHash: await bcrypt.hash(password, BCRYPT_COST),
        role: PlatformRole.SuperAdmin,
        tenantId: null,
        organizationId: null,
        active: true,
      }),
    );
    this.logger.log(`Platform super-admin created for ${email}`);
  }

  /**
   * Creates (or repairs) the platform Support Team account so every organiser
   * has a default Support Team conversation available right from signup.
   */
  async ensurePlatformSupport() {
    const isProd = this.config.get('NODE_ENV') === 'production';
    const email = (
      this.config.get<string>('PLATFORM_SUPPORT_EMAIL')?.trim().toLowerCase() ||
      (!isProd ? 'support@wedding-demo.test' : '')
    );
    const password = (
      this.config.get<string>('PLATFORM_SUPPORT_PASSWORD') ||
      (!isProd ? 'Support1234' : '')
    );
    if (!email || !password) return;

    const existing = await this.users.findOne({ where: { email } });
    if (existing) {
      if (!(await bcrypt.compare(password, existing.passwordHash))) {
        existing.passwordHash = await bcrypt.hash(password, BCRYPT_COST);
        existing.tokenVersion += 1;
      }
      existing.role = PlatformRole.Support;
      existing.active = true;
      await this.users.save(existing);
      return;
    }
    await this.users.save(
      this.users.create({
        email,
        fullName: 'Support Team',
        passwordHash: await bcrypt.hash(password, BCRYPT_COST),
        role: PlatformRole.Support,
        tenantId: null,
        organizationId: null,
        active: true,
      }),
    );
    this.logger.log(`Platform support team account created for ${email}`);
  }

  /**
   * Signup takes one of two shapes, chosen by `accountType`.
   *
   * A couple signing up for themselves gets the whole product in one go: an
   * account, a workspace, a free trial and the wedding-side logins they need
   * to actually run their site. Anything less and they land on an empty
   * dashboard with no way in.
   *
   * An organiser gets an account and a business, and no workspace at all —
   * their weddings are created one at a time, each with its own package, from
   * the organiser dashboard. Giving them a stray trial workspace named after
   * their agency would be a wedding site nobody asked for.
   */
  async signup(dto: SignupDto, context: { ip?: string; userAgent?: string }) {
    const email = dto.email.trim().toLowerCase();
    if (await this.users.findOne({ where: { email } })) {
      throw new ConflictException('An account with that email already exists');
    }
    const rejoined = await this.checkAndMarkRejoined(email, dto.fullName.trim());
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_COST);

    if (dto.accountType === AccountType.Organizer) {
      const challenge = await this.signupOrganizer(dto, email, passwordHash, context);
      return rejoined
        ? { ...challenge, rejoined: true, welcomeBackMessage: 'Welcome back! Thanks for rejoining Svinamkopa.' }
        : challenge;
    }

    const workspaceName = dto.workspaceName?.trim() || dto.fullName.trim();
    const slug = await this.tenants.uniqueSlug(workspaceName);
    const tenant = await this.tenants.create({ name: workspaceName, slug, ownerEmail: email });

    const user = await this.users.save(
      this.users.create({
        email,
        fullName: dto.fullName.trim(),
        contactNumber: dto.contactNumber?.trim() || null,
        passwordHash,
        role: PlatformRole.Owner,
        tenantId: tenant.id,
        active: true,
      }),
    );

    await this.subscriptions.startTrial(tenant.id);
    await this.seedWeddingDetails(tenant.id, workspaceName);
    await this.provisioning.provisionWeddingLogins(tenant, passwordHash, user.id);
    this.announceSignup('couple', { userId: user.id, fullName: user.fullName, email, name: workspaceName, tenantId: tenant.id });

    // The account exists, but no session until the code emailed to it is
    // entered — that is what proves the address belongs to whoever signed up.
    const challenge = await this.codes.start(user, 'signup');
    return rejoined
      ? { ...challenge, rejoined: true, welcomeBackMessage: 'Welcome back! Thanks for rejoining Svinamkopa.' }
      : challenge;
  }

  /** Checks if a previously deleted account is signing up again, updates newsletter record & sends welcome-back mail. */
  private async checkAndMarkRejoined(email: string, fullName: string): Promise<boolean> {
    const rows = await this.dataSource
      .query('SELECT email FROM newsletter_contacts WHERE email = $1 AND "deletedAt" IS NOT NULL LIMIT 1', [email])
      .catch(() => []);
    if (!rows.length) return false;
    await this.dataSource
      .query(
        'UPDATE newsletter_contacts SET "fullName" = $2, "rejoinedAt" = now(), "updatedAt" = now() WHERE email = $1',
        [email, fullName.slice(0, 120)],
      )
      .catch(() => null);
    void this.mail?.send(welcomeBackRejoinedEmail({ to: email, fullName }));
    return true;
  }

  /**
   * Gives a new workspace its opening wedding details.
   *
   * The couple already typed their names into the signup form — "Sara & Imran"
   * — so there is no reason for their site and their browser tab to sit blank
   * until they visit the dashboard. Weddings created by an organiser get this
   * row too, from the same information, so both routes produce a workspace of
   * the same shape.
   *
   * A name that is not obviously a pair is left alone rather than guessed at:
   * "The Khan Wedding" becomes the site title, and the couple can fill in
   * bride and groom names when they are ready.
   */
  private async seedWeddingDetails(tenantId: string, workspaceName: string) {
    const parts = workspaceName
      .split(/\s*(?:&|\+|\band\b)\s*/i)
      .map((part) => part.trim())
      .filter(Boolean);
    const [brideName, groomName] = parts.length === 2 ? parts : ['', ''];
    await this.weddingConfig
      .save(this.weddingConfig.create({ tenantId, brideName, groomName }))
      .catch(() => null);
  }

  private async signupOrganizer(
    dto: SignupDto,
    email: string,
    passwordHash: string,
    context: { ip?: string; userAgent?: string },
  ) {
    await this.ensurePlatformSuperAdmin().catch(() => undefined);
    await this.ensurePlatformSupport().catch(() => undefined);

    const businessName = dto.organizationName?.trim() || dto.workspaceName?.trim() || dto.fullName.trim();
    // Weddings and businesses share one slug namespace; `uniqueSlug` checks both.
    const slug = await this.tenants.uniqueSlug(businessName);

    const { user } = await this.dataSource.transaction(async (manager) => {
      const created = await manager.save(
        manager.create(PlatformUserEntity, {
          email,
          fullName: dto.fullName.trim(),
          contactNumber: dto.contactNumber?.trim() || null,
          passwordHash,
          role: PlatformRole.OrganizerOwner,
          tenantId: null,
          active: true,
        }),
      );
      const now = new Date();
      const business = await manager.save(
        manager.create(OrganizationEntity, {
          name: businessName,
          slug,
          ownerUserId: created.id,
          billingEmail: email,
          status: TenantStatus.Active,
          trialStartedAt: now,
          trialExpiresAt: new Date(now.getTime() + TRIAL_DAYS * 86_400_000),
        }),
      );
      await this.partnerCredits.initialize(manager, business.id);
      created.organizationId = business.id;
      await manager.save(created);
      return { user: created, organization: business };
    });
    this.announceSignup('organizer', { userId: user.id, fullName: user.fullName, email, name: businessName });
    return this.codes.start(user, 'signup');
  }

  async login(dto: LoginDto, context: { ip?: string; userAgent?: string }) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.users.findOne({ where: { email } });
    if (!user) {
      await this.recordLogin({ user: null, email, success: false, ...context });
      throw new UnauthorizedException('No account found with this email.');
    }
    if (!user.active || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      await this.recordLogin({ user, email, success: false, ...context });
      throw new UnauthorizedException('Email or password is incorrect');
    }
    // A dedicated review workspace can use password sign-in. Pin both immutable
    // IDs so this cannot exempt a replacement account or another workspace.
    if (user.role === PlatformRole.Owner && user.tenantId &&
      user.id === this.config.get<string>('APP_REVIEW_USER_ID') &&
      user.tenantId === this.config.get<string>('APP_REVIEW_TENANT_ID')) {
      return this.completeSignIn(user, context);
    }
    // Platform operations use password sign-in; other wedding/customer roles retain OTP.
    if ([PlatformRole.SuperAdmin, PlatformRole.Support, PlatformRole.Developer,
      PlatformRole.Sales, PlatformRole.Marketing, PlatformRole.Finance, PlatformRole.Accounts].includes(user.role)) {
      return this.completeSignIn(user, context);
    }
    // Local development only: AUTH_SKIP_OTP=true signs in with the password
    // alone. Never honoured in production.
    if (this.config.get<string>('AUTH_SKIP_OTP') === 'true' && process.env.NODE_ENV !== 'production') {
      return this.completeSignIn(user, context);
    }
    return this.codes.start(user, 'login');
  }

  /**
   * The second step of sign-up and sign-in: the code from the email turns the
   * challenge into a session.
   */
  async verifyCode(challenge: string, code: string, context: { ip?: string; userAgent?: string }) {
    const row = await this.codes.consume(challenge, code, ['signup', 'login']);
    const user = await this.users.findOne({ where: { id: row.userId } });
    if (!user || !user.active) throw new UnauthorizedException('This account is not available');
    return this.completeSignIn(user, context);
  }

  /** Sends a fresh code for a sign-up, sign-in or reset that is waiting on one. */
  resendCode(challenge: string) {
    return this.codes.resend(challenge, (id) => this.users.findOne({ where: { id } }));
  }

  /** Records the sign-in and hands back the session the dashboards expect. */
  private async completeSignIn(user: PlatformUserEntity, context: { ip?: string; userAgent?: string }) {
    user.lastLoginAt = new Date();
    await this.users.save(user);
    await this.recordLogin({ user, email: user.email, success: true, ...context });

    const tenant = user.tenantId ? await this.tenantRepo.findOne({ where: { id: user.tenantId } }) : null;
    const organization = user.organizationId
      ? await this.organizations.findOne({ where: { id: user.organizationId } })
      : null;
    return {
      ...(await this.issueToken(user)),
      tenant: tenant ? this.publicTenant(tenant) : null,
      organization: organization ? this.publicOrganization(organization) : null,
    };
  }

  /**
   * The bootstrap call every dashboard makes: who am I, and which dashboard
   * should I be looking at?
   *
   * `tenant`/`entitlement`/`guestCode` describe the one workspace this account
   * lands in — its own for a couple, its single joined wedding for a client —
   * and stay exactly as they were so the existing dashboard keeps working.
   * An organiser has none of those and gets `organization` instead; their
   * weddings are listed by the organiser endpoints, which batch the plan and
   * guest-code lookups rather than doing one round trip per wedding.
   */
  async me(userId: string) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Account not found');

    // A client has no workspace of their own; the wedding they were invited to
    // is the one their dashboard shows.
    const memberships = await this.memberships.listForUser(user.id).catch(() => []);
    const primaryTenantId = user.tenantId ?? memberships[0]?.tenantId ?? null;
    const tenant = primaryTenantId ? await this.tenantRepo.findOne({ where: { id: primaryTenantId } }) : null;

    const orgId = user.organizationId ?? tenant?.organizationId ?? null;
    const organization = orgId
      ? await this.organizations.findOne({ where: { id: orgId } })
      : null;

    const entitlement = tenant ? await this.subscriptions.entitlement(tenant.id) : null;
    const guestCode = tenant ? await this.provisioning.guestCodeFor(tenant) : null;
    const membership = tenant ? memberships.find((row) => row.tenantId === tenant.id) ?? null : null;
    const dashboardAccess = await this.resolveDashboardAccess(user, tenant, organization, entitlement, membership);

    return {
      user: this.publicUser(user),
      tenant: tenant ? this.publicTenant(tenant) : null,
      entitlement,
      dashboardAccess,
      guestCode,
      organization: organization ? this.publicOrganization(organization) : null,
      /** How this account reaches `tenant`, and what it may edit there. */
      membership: membership
        ? { role: membership.role, permissions: membership.permissions ?? null }
        : user.tenantId
          ? { role: 'owner', permissions: null }
          : null,
      weddingCount: memberships.length,
    };
  }

  /** Persists that this account has seen the first-visit free-trial welcome dialog. */
  async markTrialWelcomeSeen(userId: string) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Account not found');
    if (!user.trialWelcomeSeenAt) {
      user.trialWelcomeSeenAt = new Date();
      await this.users.save(user);
    }
    return { seen: true, trialWelcomeSeenAt: user.trialWelcomeSeenAt.toISOString() };
  }

  private async resolveDashboardAccess(
    user: PlatformUserEntity,
    tenant: TenantEntity | null,
    organization: OrganizationEntity | null,
    entitlement: Awaited<ReturnType<SubscriptionsService['entitlement']>> | null,
    membership: { role: string } | null,
  ): Promise<DashboardAccess> {
    const unlockedPaid: DashboardAccess = {
      locked: false,
      showWelcome: false,
      isTrial: false,
      hasPaidPackage: true,
      trialDays: TRIAL_DAYS,
      expiresAt: null,
      daysRemaining: null,
      hoursRemaining: null,
      packageHref: '/dashboard/package',
      canPurchase: false,
    };

    if (
      [
        PlatformRole.SuperAdmin,
        PlatformRole.Support,
        PlatformRole.Developer,
        PlatformRole.Sales,
        PlatformRole.Marketing,
        PlatformRole.Finance,
        PlatformRole.Accounts,
      ].includes(user.role)
    ) {
      return unlockedPaid;
    }

    if (user.role === PlatformRole.OrganizerOwner || user.role === PlatformRole.OrganizerStaff) {
      const canPurchase = user.role === PlatformRole.OrganizerOwner;
      if (!organization) {
        return { ...unlockedPaid, packageHref: '/organizer/credits', canPurchase };
      }

      const paidRows = await this.dataSource
        .query(
          `SELECT "currentPeriodEnd" FROM organizer_subscriptions
           WHERE "organizationId" = $1
             AND (status IN ('active', 'past_due')
               OR (status = 'cancelled' AND "currentPeriodEnd" IS NOT NULL AND "currentPeriodEnd" > now()))
           LIMIT 1`,
          [organization.id],
        )
        .catch(() => []);

      if (paidRows.length > 0) {
        return {
          locked: false,
          showWelcome: false,
          isTrial: false,
          hasPaidPackage: true,
          trialDays: TRIAL_DAYS,
          expiresAt: paidRows[0].currentPeriodEnd ? new Date(paidRows[0].currentPeriodEnd).toISOString() : null,
          daysRemaining: null,
          hoursRemaining: null,
          packageHref: '/organizer/credits',
          canPurchase,
        };
      }

      // Existing organisations created before trial tracking get a fresh 2-day
      // evaluation window on their first visit rather than an abrupt lockout.
      if (!organization.trialExpiresAt) {
        const now = new Date();
        organization.trialStartedAt = now;
        organization.trialExpiresAt = new Date(now.getTime() + TRIAL_DAYS * 86_400_000);
        await this.organizations.save(organization).catch(() => null);
      }

      const expiresMs = organization.trialExpiresAt.getTime();
      const remainingMs = Math.max(0, expiresMs - Date.now());
      const activeTrial = remainingMs > 0;

      return {
        locked: !activeTrial,
        showWelcome: activeTrial && !user.trialWelcomeSeenAt && user.role === PlatformRole.OrganizerOwner,
        isTrial: true,
        hasPaidPackage: false,
        trialDays: TRIAL_DAYS,
        expiresAt: organization.trialExpiresAt.toISOString(),
        daysRemaining: activeTrial ? Math.max(1, Math.ceil(remainingMs / 86_400_000)) : 0,
        hoursRemaining: activeTrial ? Math.max(1, Math.ceil(remainingMs / 3_600_000)) : 0,
        packageHref: '/organizer/credits',
        canPurchase,
      };
    }

    // Couple (Owner) or Client
    const canPurchase = user.role !== PlatformRole.Client || membership?.role === 'client_owner';
    if (!tenant) {
      return { ...unlockedPaid, packageHref: '/dashboard/package', canPurchase };
    }
    const defaultTenantId = await this.tenants.defaultTenantId().catch(() => null);
    if (defaultTenantId && tenant.id === defaultTenantId) {
      return { ...unlockedPaid, packageHref: '/dashboard/package', canPurchase };
    }

    const expiresMs = entitlement?.expiresAt ? new Date(entitlement.expiresAt).getTime() : null;
    const notExpired = expiresMs === null || expiresMs > Date.now();
    const usable =
      !!entitlement &&
      (entitlement.status === SubscriptionStatus.Active || entitlement.status === SubscriptionStatus.Cancelled) &&
      notExpired;

    if (usable && !entitlement.isTrial) {
      return {
        locked: false,
        showWelcome: false,
        isTrial: false,
        hasPaidPackage: true,
        trialDays: TRIAL_DAYS,
        expiresAt: entitlement.expiresAt,
        daysRemaining: entitlement.daysRemaining,
        hoursRemaining: expiresMs !== null ? Math.max(0, Math.ceil((expiresMs - Date.now()) / 3_600_000)) : null,
        packageHref: '/dashboard/package',
        canPurchase,
      };
    }

    if (usable && entitlement.isTrial) {
      const remainingMs = expiresMs !== null ? Math.max(0, expiresMs - Date.now()) : TRIAL_DAYS * 86_400_000;
      return {
        locked: false,
        showWelcome: !user.trialWelcomeSeenAt,
        isTrial: true,
        hasPaidPackage: false,
        trialDays: TRIAL_DAYS,
        expiresAt: entitlement.expiresAt,
        daysRemaining: Math.max(1, Math.ceil(remainingMs / 86_400_000)),
        hoursRemaining: Math.max(1, Math.ceil(remainingMs / 3_600_000)),
        packageHref: '/dashboard/package',
        canPurchase,
      };
    }

    return {
      locked: true,
      showWelcome: false,
      isTrial: !!entitlement?.isTrial,
      hasPaidPackage: false,
      trialDays: TRIAL_DAYS,
      expiresAt: entitlement?.expiresAt ?? null,
      daysRemaining: 0,
      hoursRemaining: 0,
      packageHref: '/dashboard/package',
      canPurchase,
    };
  }

  /**
   * Deletes the signed-in account (App Store guideline 5.1.1(v)). A couple who
   * signed up for themselves owns their workspace outright, so it goes with
   * them. Everyone else loses only their own login: the weddings an organiser
   * built belong to the couples who paid for them and stay online.
   */
  async deleteOwnAccount(userId: string, dto: DeleteAccountDto) {
    const user = await this.users.findOne({ where: { id: userId } });
    // 403, not 401: a mistyped password must not sign the app out.
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new ForbiddenException('Your password is incorrect');
    }
    const customerRoles = [PlatformRole.Owner, PlatformRole.OrganizerOwner, PlatformRole.OrganizerStaff, PlatformRole.Client];
    if (!customerRoles.includes(user.role)) {
      throw new BadRequestException('Platform staff accounts are removed by a super admin');
    }
    await this.dataSource.transaction(async (manager) => {
      // Keep the email in our newsletter list for email news and so we can show
      // "No account found" on login and "Thanks for rejoining" if they sign up again.
      await manager.query(
        `INSERT INTO newsletter_contacts (email, "fullName", source, subscribed, "deletedAt", "updatedAt")
         VALUES ($1, $2, 'deleted_account', true, now(), now())
         ON CONFLICT (email) DO UPDATE
         SET "fullName" = EXCLUDED."fullName", "deletedAt" = now(), "updatedAt" = now()`,
        [user.email.trim().toLowerCase(), user.fullName.slice(0, 120)],
      );
      if (user.role === PlatformRole.Owner && user.tenantId) {
        await deleteTenantData(manager, user.tenantId);
      }
      await manager.query('DELETE FROM access_codes WHERE "platformUserId" = $1', [user.id]);
      await manager.query('DELETE FROM tenant_members WHERE "userId" = $1', [user.id]);
      await manager.query('DELETE FROM password_resets WHERE "userId" = $1', [user.id]);
      await manager.query('DELETE FROM platform_auth_codes WHERE "userId" = $1', [user.id]);
      await manager.query('DELETE FROM platform_login_events WHERE "userId" = $1', [user.id]);
      await manager.query('DELETE FROM platform_users WHERE id = $1', [user.id]);
    });
    await this.mail?.send(accountDeletedEmail({ to: user.email, fullName: user.fullName })).catch(() => null);
    this.logger.log(`Account ${user.id} (${user.role}) deleted by its owner`);
    return { deleted: true };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user || !(await bcrypt.compare(dto.currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('Your current password is incorrect');
    }
    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_COST);
    user.passwordHash = passwordHash;
    // Ends every other session, including the one that leaked the old password.
    user.tokenVersion += 1;
    await this.users.save(user);
    // One password, not one per site: the change has to reach every wedding-site
    // login provisioned for this account — their own workspace, and every
    // wedding an organiser runs — or those dashboards would still accept the
    // old one. Bumping tokenVersion there ends those sessions too.
    await this.provisioning.syncPasswordForUser(user.id, passwordHash);
    // Accounts created before site logins carried `platformUserId` are matched
    // the old way, by workspace, so nobody is left with a stale site password.
    if (user.tenantId) {
      await this.accessCodes.update(
        { tenantId: user.tenantId, role: UserRole.SuperAdmin },
        { passwordHash, tokenVersion: () => '"tokenVersion" + 1' },
      );
    }
    return this.issueToken(user);
  }

  private async recordLogin(input: {
    user: PlatformUserEntity | null;
    email: string;
    success: boolean;
    ip?: string;
    userAgent?: string;
  }) {
    await this.loginEvents
      .save(
        this.loginEvents.create({
          userId: input.user?.id ?? null,
          tenantId: input.user?.tenantId ?? null,
          email: input.email.slice(0, 160),
          success: input.success,
          ip: input.ip?.slice(0, 64) ?? null,
          userAgent: input.userAgent?.slice(0, 255) ?? null,
        }),
      )
      .catch(() => null);
  }

  // --- forgotten passwords ---------------------------------------------------

  /**
   * Starts a reset.
   *
   * Always answers the same way, whether or not the address has an account:
   * a different response for a known email turns this endpoint into a way to
   * find out who has one. The work is roughly the same either way too, so the
   * timing does not give it away.
   */
  async forgotPassword(email: string) {
    const address = email.trim().toLowerCase();
    const user = await this.users.findOne({ where: { email: address, active: true } }).catch(() => null);
    // A code by email from the support mailbox; an unknown address gets a
    // challenge of the same shape that no code will ever match.
    return user ? this.codes.start(user, 'reset') : this.codes.decoy(address);
  }

  /** Finishes a reset: the emailed code, then the new password, then a session. */
  async resetPasswordWithCode(challenge: string, code: string, password: string, context: { ip?: string; userAgent?: string }) {
    const row = await this.codes.consume(challenge, code, ['reset']);
    const user = await this.users.findOne({ where: { id: row.userId } });
    if (!user || !user.active) throw new BadRequestException('This code is no longer valid');
    await this.applyNewPassword(user, password);
    return this.completeSignIn(user, context);
  }

  /** Whether a reset link is still good, without spending it. */
  async checkResetToken(token: string) {
    const row = await this.findLiveReset(token);
    const user = await this.users.findOne({ where: { id: row.userId } });
    return { email: user?.email ?? '', expiresAt: row.expiresAt };
  }

  /**
   * Spends the link and sets the new password.
   *
   * Everything a password change does has to happen here too: sessions on
   * every device end, and the wedding-site logins this account owns move to
   * the new password — otherwise the old one would still open those dashboards.
   */
  async resetPassword(token: string, password: string) {
    const row = await this.findLiveReset(token);
    const user = await this.users.findOne({ where: { id: row.userId } });
    if (!user) throw new BadRequestException('This link is no longer valid');

    row.usedAt = new Date();
    await this.resets.save(row);
    await this.applyNewPassword(user, password);
    return this.issueToken(user);
  }

  /**
   * Everything a password change does: sessions on every device end, and the
   * wedding-site logins this account owns move to the new password — otherwise
   * the old one would still open those dashboards.
   */
  private async applyNewPassword(user: PlatformUserEntity, password: string) {
    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    user.passwordHash = passwordHash;
    user.tokenVersion += 1;
    await this.users.save(user);

    await this.provisioning.syncPasswordForUser(user.id, passwordHash);
    if (user.tenantId) {
      await this.accessCodes.update(
        { tenantId: user.tenantId, role: UserRole.SuperAdmin },
        { passwordHash, tokenVersion: () => '"tokenVersion" + 1' },
      );
    }
  }

  private async findLiveReset(token: string): Promise<PasswordResetEntity> {
    const row = await this.resets.findOne({
      where: { tokenHash: createHash('sha256').update(token).digest('hex') },
    });
    // One message for missing, used and expired — a probe must not learn which.
    if (!row || row.usedAt || row.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException('This password reset link is no longer valid');
    }
    return row;
  }

  /** Public so invitation acceptance can hand a brand-new client a session. */
  async issueToken(user: PlatformUserEntity) {
    const payload = {
      sub: user.id,
      id: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId ?? null,
      organizationId: user.organizationId ?? null,
      tokenVersion: user.tokenVersion,
      typ: PLATFORM_TOKEN_TYPE,
    };
    return { accessToken: await this.jwt.signAsync(payload, { expiresIn: TOKEN_TTL }), user: this.publicUser(user) };
  }

  private publicUser(user: PlatformUserEntity) {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      jobRole: user.jobRole ?? null,
      tenantId: user.tenantId ?? null,
      organizationId: user.organizationId ?? null,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt ?? null,
    };
  }

  private publicTenant(tenant: TenantEntity) {
    return { id: tenant.id, name: tenant.name, slug: tenant.slug, status: tenant.status };
  }

  private publicOrganization(organization: OrganizationEntity) {
    return {
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      status: organization.status,
      billingEmail: organization.billingEmail ?? null,
      logoUrl: organization.logoUrl ?? null,
    };
  }
}
