import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request } from 'express';
import { Repository } from 'typeorm';
import { AccessCodeEntity } from '../../database/entities';
import { UserRole } from '../../common/enums';
import { FeatureGateService } from '../../platform/tenancy/feature-gate.service';

/**
 * Allows only the couple (super-admin) through. Used to protect login/code
 * management — organisers can edit content but cannot create access codes.
 * This is the single most sensitive guard in the app (it fronts the panel
 * that creates/edits every other login), so it gets the same tokenVersion
 * re-check as AdminGuard.
 */
@Injectable()
export class SuperAdminGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    @InjectRepository(AccessCodeEntity) private readonly codes: Repository<AccessCodeEntity>,
    private readonly featureGate: FeatureGateService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request & { tenantId?: string }>();
    const token = request.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!token) throw new UnauthorizedException('Admin token required');

    let payload: { id: string; role: UserRole; tokenVersion: number };
    try {
      payload = await this.jwt.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired admin token');
    }
    // Only the couple (super-admin) may manage logins — organisers, including
    // restricted team members, cannot create or change access codes.
    if (payload.role !== UserRole.SuperAdmin) {
      throw new UnauthorizedException('Only the couple can manage logins');
    }

    // Same revocation check as AdminGuard: a valid signature isn't enough if
    // the login's tokenVersion has moved on since this token was issued.
    const current = await this.codes.findOne({ where: { id: payload.id } });
    if (!current || current.tokenVersion !== payload.tokenVersion) {
      throw new UnauthorizedException('Session revoked, please log in again');
    }
    // Same reasoning as AdminGuard: the workspace comes from the login row.
    if (current.tenantId) request.tenantId = current.tenantId;

    // The workspace just changed from whatever the request asked for to the
    // one this login actually belongs to, so the package check the middleware
    // ran was against the wrong workspace. Without this, an admin whose
    // wedding never bought a package could reach it by sending some other
    // wedding's slug in `X-Tenant`.
    await this.featureGate.assertForUrl(request.tenantId!, request.originalUrl);
    return true;
  }
}
