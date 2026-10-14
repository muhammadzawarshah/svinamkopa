import { Injectable, NestMiddleware, NotFoundException } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { TenantService } from './tenant.service';
import { TENANT_HEADER } from './tenant.constants';
import { FeatureGateService } from './feature-gate.service';

/**
 * Puts `req.tenantId` on every request before any controller runs.
 *
 * The workspace is taken from the `X-Tenant` header (what a customer's site
 * sends) or a `?tenant=` query parameter (handy for links and for testing).
 * Anything unrecognised — including no hint at all — resolves to the default
 * workspace, which is what keeps the original single-site deployment working
 * without a single client change.
 */
@Injectable()
export class TenantMiddleware implements NestMiddleware {
  constructor(
    private readonly tenants: TenantService,
    private readonly featureGate: FeatureGateService,
  ) {}

  async use(request: Request & { tenantId?: string }, _response: Response, next: NextFunction) {
    const header = request.headers[TENANT_HEADER];
    const hint = (Array.isArray(header) ? header[0] : header) ?? (request.query.tenant as string | undefined);

    if (hint?.trim()) {
      // A workspace was named and did not exist. Falling back to the default
      // one here — as this used to — silently served the original wedding's
      // names, photos and schedule to anyone with a mistyped link or a stale
      // bookmark for a deleted site. Showing a guest the wrong couple's
      // wedding is worse in every case than telling them the link is dead.
      const resolved = await this.tenants.resolve(hint);
      if (!resolved) throw new NotFoundException('This wedding site is not available');
      request.tenantId = resolved;
    } else {
      // No workspace named at all: the original single-site deployment, which
      // has never sent one and must keep working untouched.
      request.tenantId = await this.tenants.defaultTenantId();
    }

    // Package selection must be enforced by the API, not only hidden in the
    // customer dashboard. This covers direct browser/API URLs as well.
    //
    // This is the check for public and unauthenticated calls. Requests that
    // carry an admin token are checked a second time by the admin guards,
    // which replace the workspace above with the token's own — see
    // FeatureGateService for why both are needed.
    await this.featureGate.assertForUrl(request.tenantId, request.originalUrl);
    next();
  }
}
