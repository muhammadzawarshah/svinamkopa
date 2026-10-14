import { Injectable, NotFoundException } from '@nestjs/common';
import { SubscriptionsService } from '../billing/subscriptions.service';
import { PlanFeature } from '../platform.enums';
import { TenantService } from './tenant.service';

/**
 * Decides whether a workspace has paid for the part of the API being asked
 * for. One place, because the answer has to be identical everywhere it is
 * asked — and because it is asked twice per request for a reason.
 *
 * TenantMiddleware asks first, using the workspace named by the request. That
 * covers every public and unauthenticated call. But an admin token names its
 * own workspace, and the admin guards deliberately override the request's
 * choice with it — so a login whose wedding never bought the memories package
 * could reach its own memories data simply by putting some other wedding's
 * slug in `X-Tenant`: the middleware would check the wrong workspace and wave
 * it through. The guards therefore ask again once the real workspace is known.
 */
@Injectable()
export class FeatureGateService {
  constructor(
    private readonly subscriptions: SubscriptionsService,
    private readonly tenants: TenantService,
  ) {}

  /**
   * Which package a request needs, from its URL.
   *
   * Reads the full `/api/...` path rather than Express's `req.path`: Nest
   * mounts middleware with `app.use(route, handler)`, which moves the matched
   * route into `baseUrl` and leaves `path` as "/". Matching on the `/api`
   * prefix also keeps this away from the static media handler at `/uploads`,
   * which a website-only wedding still needs for its gallery files.
   */
  featureForUrl(originalUrl: string | undefined): PlanFeature | null {
    const url = (originalUrl || '').split('?')[0];
    const apiPath = url === '/api' || url.startsWith('/api/') ? url.slice(4) : null;
    if (!apiPath) return null;
    if (apiPath.startsWith('/wedding')) return PlanFeature.Website;
    if (apiPath.startsWith('/uploads')) return PlanFeature.Memories;
    return null;
  }

  /**
   * Throws unless the workspace may use this feature.
   *
   * A 404 rather than a 402/403 keeps expired and other-package details
   * private, and gives the public site the same answer as a feature that was
   * never bought.
   */
  async assert(tenantId: string, feature: PlanFeature | null): Promise<void> {
    if (!feature) return;
    // The original client project predates subscriptions. Keep that one legacy
    // workspace live without inventing a payment or grant record; every
    // workspace created through product signup is enforced normally.
    if (tenantId === (await this.tenants.defaultTenantId())) return;
    const entitlement = await this.subscriptions.entitlement(tenantId);
    if (!entitlement.features.includes(feature)) {
      throw new NotFoundException('This part of the wedding site is not available');
    }
  }

  /** Convenience for the guards: check the request's URL against a workspace. */
  assertForUrl(tenantId: string, originalUrl: string | undefined): Promise<void> {
    return this.assert(tenantId, this.featureForUrl(originalUrl));
  }
}
