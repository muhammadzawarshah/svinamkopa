import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request } from 'express';
import { Repository } from 'typeorm';
import { PlatformUserEntity } from '../entities';
import { PlatformRole } from '../platform.enums';
import { DEFAULT_TENANT_SLUG } from '../tenancy/tenant.constants';
import { PlatformPrincipal } from './platform-user.decorator';

/** Marks a token as belonging to the SaaS layer, not to a wedding site. */
export const PLATFORM_TOKEN_TYPE = 'platform';

const TRIAL_EXPIRED_MESSAGE =
  'Your 2-day free trial has ended. Please purchase a package to continue using your dashboard.';

/**
 * Routes an expired-trial account may still call so it can inspect its state,
 * sign out, or complete a package purchase to unlock the dashboard.
 */
function isAllowedWhenTrialExpired(request: Request): boolean {
  const rawPath = (request.originalUrl || request.url || '').split('?')[0];
  const path = rawPath.startsWith('/api/') ? rawPath.slice(4) : rawPath;
  const method = (request.method || 'GET').toUpperCase();

  if (
    path === '/platform/auth/me' ||
    path === '/platform/auth/trial-welcome-seen' ||
    path === '/platform/auth/change-password'
  ) {
    return true;
  }
  if (path === '/plans' || path.startsWith('/plans/')) return true;
  if (path === '/billing' || path.startsWith('/billing/')) return true;
  if (path === '/organizer-packages' || path.startsWith('/organizer-packages/')) return true;
  if (method === 'GET' && (path === '/platform/org' || path === '/platform/org/partner')) return true;
  return false;
}

/**
 * Verifies a customer's platform session. Both token families are signed with
 * the same JWT_SECRET, so the `typ` claim is what stops a wedding admin token
 * from being replayed here (and vice versa — those guards check `role`).
 */
@Injectable()
export class PlatformAuthGuard implements CanActivate {
  constructor(
    protected readonly jwt: JwtService,
    @InjectRepository(PlatformUserEntity) protected readonly users: Repository<PlatformUserEntity>,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request & { platformUser?: PlatformPrincipal }>();
    const token = request.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!token) throw new UnauthorizedException('Sign in to continue');

    let payload: PlatformPrincipal & { typ?: string; sub?: string };
    try {
      payload = await this.jwt.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Your session has expired, please sign in again');
    }
    if (payload.typ !== PLATFORM_TOKEN_TYPE) throw new UnauthorizedException('Sign in to continue');

    // A valid signature is not enough: the account must still exist, still be
    // active, and the token must predate no password change.
    const user = await this.users.findOne({ where: { id: payload.sub ?? payload.id } });
    if (!user || !user.active) throw new UnauthorizedException('This account is no longer active');
    if (user.tokenVersion !== payload.tokenVersion) {
      throw new UnauthorizedException('Session ended, please sign in again');
    }

    request.platformUser = {
      id: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId ?? null,
      organizationId: user.organizationId ?? null,
      tokenVersion: user.tokenVersion,
    };

    await this.assertTrialOrSubscriptionActive(user, request);
    return true;
  }

  private async assertTrialOrSubscriptionActive(user: PlatformUserEntity, request: Request): Promise<void> {
    if (isAllowedWhenTrialExpired(request)) return;
    const manager = this.users.manager;
    if (!manager?.query) return;

    if (user.role === PlatformRole.OrganizerOwner || user.role === PlatformRole.OrganizerStaff) {
      if (!user.organizationId) return;
      const orgRows = await manager
        .query('SELECT "trialExpiresAt" FROM organizations WHERE id = $1 LIMIT 1', [user.organizationId])
        .catch(() => []);
      const trialExpiresAt = orgRows[0]?.trialExpiresAt ? new Date(orgRows[0].trialExpiresAt) : null;
      if (!trialExpiresAt || trialExpiresAt.getTime() > Date.now()) return;

      const paidRows = await manager
        .query(
          `SELECT 1 FROM organizer_subscriptions
           WHERE "organizationId" = $1
             AND (status IN ('active', 'past_due')
               OR (status = 'cancelled' AND "currentPeriodEnd" IS NOT NULL AND "currentPeriodEnd" > now()))
           LIMIT 1`,
          [user.organizationId],
        )
        .catch(() => []);
      if (paidRows.length === 0) {
        throw new ForbiddenException(TRIAL_EXPIRED_MESSAGE);
      }
      return;
    }

    if (user.role === PlatformRole.Owner || user.role === PlatformRole.Client) {
      let tenantId = user.tenantId ?? null;
      if (!tenantId) {
        const memberRows = await manager
          .query('SELECT "tenantId" FROM tenant_members WHERE "userId" = $1 ORDER BY "createdAt" ASC LIMIT 1', [user.id])
          .catch(() => []);
        tenantId = memberRows[0]?.tenantId ?? null;
      }
      if (!tenantId) return;

      const tenantRows = await manager
        .query('SELECT slug FROM tenants WHERE id = $1 LIMIT 1', [tenantId])
        .catch(() => []);
      if (tenantRows[0]?.slug === DEFAULT_TENANT_SLUG) return;

      const anySub = await manager
        .query('SELECT 1 FROM subscriptions WHERE "tenantId" = $1 LIMIT 1', [tenantId])
        .catch(() => []);
      if (anySub.length === 0) return;

      const usableSub = await manager
        .query(
          `SELECT 1 FROM subscriptions
           WHERE "tenantId" = $1
             AND status IN ('active', 'cancelled')
             AND ("expiresAt" IS NULL OR "expiresAt" > now())
           LIMIT 1`,
          [tenantId],
        )
        .catch(() => []);
      if (usableSub.length === 0) {
        throw new ForbiddenException(TRIAL_EXPIRED_MESSAGE);
      }
    }
  }
}
