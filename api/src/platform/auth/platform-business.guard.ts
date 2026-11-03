import { ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { PlatformAuthGuard } from './platform-auth.guard';
import { PlatformRole } from '../platform.enums';

const ACCOUNTS_ACCESS = 'platform:accounts-access';
export const AccountsAccess = () => SetMetadata(ACCOUNTS_ACCESS, true);

/** Default-deny: only explicitly marked customer-account endpoints are shared. */
@Injectable()
export class PlatformAccountsGuard extends PlatformAuthGuard {
  async canActivate(context: ExecutionContext) {
    await super.canActivate(context);
    const request = context.switchToHttp().getRequest();
    if (request.platformUser.role === PlatformRole.SuperAdmin) return true;
    const marked = Reflect.getMetadata(ACCOUNTS_ACCESS, context.getHandler()) === true;
    if (request.platformUser.role === PlatformRole.Accounts && marked &&
      (!request.params.kind || request.params.kind === 'accounts')) return true;
    throw new ForbiddenException('This account cannot access this administration area');
  }
}

@Injectable()
export class PlatformBusinessGuard extends PlatformAuthGuard {
  async canActivate(context: ExecutionContext) {
    await super.canActivate(context);
    const request = context.switchToHttp().getRequest();
    const roles: Record<string, PlatformRole> = {
      sales: PlatformRole.Sales, marketing: PlatformRole.Marketing, finance: PlatformRole.Finance,
    };
    const expected = roles[request.params.kind];
    if (request.platformUser.role === PlatformRole.SuperAdmin ||
      (expected && request.platformUser.role === expected)) return true;
    throw new ForbiddenException('This account cannot access this dashboard');
  }
}
