import { ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { PlatformRole } from '../platform.enums';
import { PlatformAuthGuard } from './platform-auth.guard';
import type { PlatformPrincipal } from './platform-user.decorator';

/**
 * The platform owner's guard. Fronts every endpoint that can read other
 * people's accounts and payments or change what the product costs, so it
 * deliberately re-checks the role against the freshly loaded database row
 * (via PlatformAuthGuard) rather than trusting the token's own claim.
 */
@Injectable()
export class PlatformSuperAdminGuard extends PlatformAuthGuard {
  async canActivate(context: ExecutionContext) {
    await super.canActivate(context);
    const user: PlatformPrincipal = context.switchToHttp().getRequest().platformUser;
    if (user.role !== PlatformRole.SuperAdmin) {
      throw new ForbiddenException('Platform administrators only');
    }
    return true;
  }
}
