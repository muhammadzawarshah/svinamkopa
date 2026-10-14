import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request } from 'express';
import { Repository } from 'typeorm';
import { AccessCodeEntity } from '../../database/entities';
import { UserRole } from '../../common/enums';
import { FeatureGateService } from '../../platform/tenancy/feature-gate.service';
import { SECTION_KEY } from './section.decorator';

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    @InjectRepository(AccessCodeEntity) private readonly codes: Repository<AccessCodeEntity>,
    private readonly featureGate: FeatureGateService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request & { tenantId?: string }>();
    const token = request.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!token) throw new UnauthorizedException('Admin token required');

    let payload: { id: string; role: UserRole; permissions?: string[] | null; tokenVersion: number };
    try {
      payload = await this.jwt.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired admin token');
    }

    if (![UserRole.Organizer, UserRole.SuperAdmin].includes(payload.role)) {
      throw new UnauthorizedException('Admin access required');
    }

    // A valid signature isn't enough on its own — the token must still match
    // the login's current tokenVersion. A password reset (or the row being
    // deleted) bumps/removes that value, so any token issued before the reset
    // is rejected here even though it hasn't expired and verifies fine.
    const current = await this.codes.findOne({ where: { id: payload.id } });
    if (!current || current.tokenVersion !== payload.tokenVersion) {
      throw new UnauthorizedException('Session revoked, please log in again');
    }

    // Admin writes act on the workspace the login belongs to, taken from the
    // database row rather than the request header — otherwise one customer's
    // organiser could edit another customer's site by sending a different
    // X-Tenant value.
    if (current.tenantId) request.tenantId = current.tenantId;

    // The workspace just changed from whatever the request asked for to the
    // one this login actually belongs to, so the package check the middleware
    // ran was against the wrong workspace. Without this, an admin whose
    // wedding never bought a package could reach it by sending some other
    // wedding's slug in `X-Tenant`.
    await this.featureGate.assertForUrl(request.tenantId!, request.originalUrl);

    // Super-admin can do everything. Untagged endpoints (reads) are open to any
    // admin. For tagged write endpoints, a restricted organiser must have been
    // granted that section; `permissions == null` means a legacy full organiser.
    if (payload.role === UserRole.SuperAdmin) return true;
    const section = this.reflector.get<string>(SECTION_KEY, context.getHandler());
    if (!section) return true;
    if (payload.permissions == null) return true;
    const granted = Array.isArray(payload.permissions) ? payload.permissions.filter(Boolean) : [];
    if (!granted.includes(section)) {
      throw new ForbiddenException('You do not have access to this section');
    }
    return true;
  }
}
