import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request } from 'express';
import { Repository } from 'typeorm';
import { PlatformUserEntity } from '../entities';
import { PlatformPrincipal } from './platform-user.decorator';

/** Marks a token as belonging to the SaaS layer, not to a wedding site. */
export const PLATFORM_TOKEN_TYPE = 'platform';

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
    return true;
  }
}
