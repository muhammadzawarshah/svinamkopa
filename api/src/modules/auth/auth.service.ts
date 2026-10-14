import { Injectable, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import { In, IsNull, Repository } from 'typeorm';
import { AccessCodeEntity } from '../../database/entities';
import { UserRole } from '../../common/enums';
import { MembershipService } from '../../platform/tenancy/membership.service';
import type { PlatformPrincipal } from '../../platform/auth/platform-user.decorator';

@Injectable()
export class AuthService implements OnModuleInit {
  constructor(
    @InjectRepository(AccessCodeEntity) private readonly codes: Repository<AccessCodeEntity>,
    private readonly memberships: MembershipService,
    private readonly jwt: JwtService,
  ) {}

  // No admin logins are seeded anymore (there used to be three fixed 4-digit
  // codes here: 1001/1002/9001). Organisers are created from the dashboard;
  // super-admin provisioning remains in `scripts/set-admin-password.ts`.
  async onModuleInit() {
    try {
      await this.ensureAccessCodeColumns();
    } catch {
      // Database not reachable yet.
    }
  }

  private async ensureAccessCodeColumns() {
    await this.codes.query(
      'ALTER TABLE access_codes ADD COLUMN IF NOT EXISTS attending boolean NOT NULL DEFAULT true',
    );
  }

  /**
   * Every lookup here is scoped to one workspace: the same 4-digit code can be
   * a valid guest invite for two different weddings, and an admin password
   * must never let its owner into somebody else's dashboard.
   */
  async login(tenantId: string, code: string) {
    // Guests: unchanged, exact match on the shared 4-digit invite code.
    const guest = await this.codes
      .findOne({ where: { tenantId, code, active: true, role: UserRole.Guest } })
      .catch(() => null);
    if (guest) return this.issueToken(guest);

    // Organiser rows created before dashboard codes were hashed keep working
    // with their existing 4-digit code. Creating or editing one now stores its
    // hash, so this compatibility path naturally disappears as rows are saved.
    const legacyOrganizer = await this.codes
      .findOne({ where: { tenantId, code, active: true, role: UserRole.Organizer, passwordHash: IsNull() } })
      .catch(() => null);
    if (legacyOrganizer) return this.issueToken(legacyOrganizer);

    // Organiser/super-admin: the same submitted value is checked as a password
    // against every active admin login's hash. There is no separate username
    // field (the login form only ever had one input), so this is a compare
    // against each candidate rather than a lookup-then-verify — with at most a
    // handful of admin rows the cost is negligible.
    const admins = await this.codes
      .find({ where: { tenantId, active: true, role: In([UserRole.SuperAdmin, UserRole.Organizer]) } })
      .catch(() => []);
    for (const admin of admins) {
      if (!admin.passwordHash) continue;
      if (await bcrypt.compare(code, admin.passwordHash)) return this.issueToken(admin);
    }

    throw new UnauthorizedException('Invalid wedding access code');
  }

  /**
   * The site session behind an already-signed-in platform account.
   *
   * Setting up a wedding used to ask for the same password twice: once to sign
   * in to the product, then again at the site's own gate — even though signup
   * copies the account's password hash into the site's admin login, so it was
   * literally the same secret. This turns the session the customer already has
   * into the site token that gate would have issued.
   *
   * It grants nothing new: MembershipService decides whether this account may
   * touch this wedding at all, and the login row it lands on carries exactly
   * the role and sections that password would have. An account with no claim
   * on the workspace gets the same 404 an unknown wedding gets, and the site
   * falls back to asking for a password.
   */
  async siteSession(tenantId: string, user: PlatformPrincipal) {
    const access = await this.memberships.requireAccess(user, tenantId);

    // The login provisioned for this account on this wedding: an organiser's
    // own, or a client's, with whatever sections they were granted.
    let login = await this.codes.findOne({
      where: { tenantId: access.tenant.id, platformUserId: user.id, active: true },
    });

    // Full-access accounts (a couple's own workspace, the organisation that
    // owns the wedding, us) fall back to the workspace's owner login. This is
    // what covers rows provisioned before `platformUserId` existed.
    if (!login && access.permissions === null) {
      login = await this.codes.findOne({
        where: { tenantId: access.tenant.id, role: UserRole.SuperAdmin, active: true },
        order: { createdAt: 'ASC' },
      });
    }

    if (!login) throw new UnauthorizedException('This account has no login on this wedding site');
    return this.issueToken(login);
  }

  private async issueToken(access: AccessCodeEntity) {
    const payload = {
      sub: access.label,
      // Stable identifier for AdminGuard's per-request tokenVersion check —
      // `label` is editable, `id` never changes.
      id: access.id,
      role: access.role,
      // Carried in the token so AdminGuard can scope every admin write to the
      // workspace the login belongs to, without trusting a request header.
      tenantId: access.tenantId ?? null,
      attending: access.attending,
      // Section grants for restricted organiser logins; null = full access.
      permissions: access.permissions ?? null,
      tokenVersion: access.tokenVersion,
    };
    return { accessToken: await this.jwt.signAsync(payload), user: payload };
  }
}
