import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { SubscriptionsService } from '../billing/subscriptions.service';
import { TenantStatus } from '../platform.enums';
import { TenantId } from './tenant.decorator';
import { TenantService } from './tenant.service';

/**
 * What a customer's public site needs to know about itself before it renders:
 * which workspace it resolved to, whether that workspace is still open, and
 * which of the two products it has paid for.
 *
 * Public on purpose — it exposes no billing amounts, only the feature flags
 * the site would reveal anyway by what it does or does not show.
 */
@Controller('site')
export class SiteController {
  constructor(
    private readonly tenants: TenantService,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  /**
   * Strict slug lookup, for anything that has to *choose* a wedding rather
   * than already be on one — the mobile app's join screen above all.
   *
   * The plain `GET /site` above answers for whatever workspace the middleware
   * resolved, and the middleware falls back to the default workspace when it
   * recognises nothing. That fallback is right for a deployed site and wrong
   * here: it would silently join a guest who mistyped their code to somebody
   * else's wedding.
   */
  @Get('lookup/:slug')
  async lookup(@Param('slug') slug: string) {
    const tenantId = await this.tenants.resolve(slug);
    if (!tenantId) throw new NotFoundException('No wedding found with that code');
    return this.describe(tenantId);
  }

  @Get()
  async site(@TenantId() tenantId: string) {
    return this.describe(tenantId);
  }

  /** What a site may show about itself: never a price, only the feature flags
   *  it would reveal anyway by what it does and does not render. */
  private async describe(tenantId: string) {
    const tenant = await this.tenants.byId(tenantId);
    if (tenant.status === TenantStatus.Suspended) {
      throw new NotFoundException('This wedding site is not available');
    }
    const entitlement = await this.subscriptions.entitlement(tenantId);
    const organization = await this.tenants.organizationForTenant(tenantId);
    return {
      tenant: { id: tenant.id, name: tenant.name, slug: tenant.slug },
      logoUrl: await this.tenants.branding(tenantId),
      organization,
      features: entitlement.features,
      status: entitlement.status,
      isTrial: entitlement.isTrial,
      expiresAt: entitlement.expiresAt,
    };
  }
}
