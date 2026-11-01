import { ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { PlatformAuthGuard } from '../auth/platform-auth.guard';
import { PlatformRole } from '../platform.enums';
import type { PlatformPrincipal } from '../auth/platform-user.decorator';

@Injectable()
export class PlatformDeveloperGuard extends PlatformAuthGuard {
  async canActivate(context: ExecutionContext) {
    await super.canActivate(context);
    const user: PlatformPrincipal = context.switchToHttp().getRequest().platformUser;
    if (user.role !== PlatformRole.Developer) throw new ForbiddenException('Developer accounts only');
    return true;
  }
}
