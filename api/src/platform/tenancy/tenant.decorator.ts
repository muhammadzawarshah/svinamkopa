import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * The workspace this request belongs to, resolved by TenantMiddleware. Always
 * a real id — the middleware falls back to the default workspace rather than
 * ever handing a handler `undefined`.
 */
export const TenantId = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string =>
    context.switchToHttp().getRequest().tenantId,
);
