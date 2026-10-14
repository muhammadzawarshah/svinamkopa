import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { PlatformRole } from '../platform.enums';

/** What PlatformAuthGuard puts on the request after verifying the token. */
export type PlatformPrincipal = {
  id: string;
  email: string;
  role: PlatformRole;
  /** A direct-signup couple's own workspace; null for organisers and clients. */
  tenantId: string | null;
  /** An organiser account's business; null for everyone else. */
  organizationId: string | null;
  tokenVersion: number;
};

/** `@CurrentUser() user: PlatformPrincipal` in any guard-protected handler. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): PlatformPrincipal =>
    context.switchToHttp().getRequest().platformUser,
);
