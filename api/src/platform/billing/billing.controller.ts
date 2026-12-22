import { OrganizerPackagesService } from '../partners/organizer-packages.service';
import { PlatformRole } from '../platform.enums';
import { PlatformSuperAdminGuard } from '../auth/platform-super-admin.guard';
import { BadRequestException, Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { PlatformAuthGuard } from '../auth/platform-auth.guard';
import { CurrentUser, type PlatformPrincipal } from '../auth/platform-user.decorator';
import { MembershipService } from '../tenancy/membership.service';
import { BillingService } from './billing.service';
import { CapturePayPalDto, ConfirmCheckoutDto, QuoteDto, StartCheckoutDto } from './billing.dto';
import { SubscriptionsService } from './subscriptions.service';

@Controller('billing')
export class BillingController {
  constructor(
    private readonly billing: BillingService,
    private readonly organizerPackages: OrganizerPackagesService,
    private readonly subscriptions: SubscriptionsService,
    private readonly membership: MembershipService,
  ) {}

  /**
   * Which workspace this call is paying for.
   *
   * An organiser buys one package per client, so the wedding is named in the
   * request; a couple buying for themselves names nothing and gets their own.
   * Either way the id is checked against what the account actually owns —
   * accepting it unverified would let anyone buy, cancel or read the receipts
   * of a workspace they merely know the id of.
   */
  private async billableTenant(user: PlatformPrincipal, tenantId?: string): Promise<string> {
    if (tenantId) return (await this.membership.requirePurchaseAccess(user, tenantId)).tenant.id;
    if (!user.tenantId) {
      throw new BadRequestException('Choose which wedding this package is for');
    }
    return user.tenantId;
  }

  /** Lets the checkout page hide a button we have no keys for. */
  @Get('providers')
  providers() {
    return this.billing.availableProviders();
  }

  /**
   * The price to show before paying: the package's price, the credit for a
   * package still running, and what is left to charge.
   */
  @UseGuards(PlatformAuthGuard)
  @Get('quote')
  async quote(@CurrentUser() user: PlatformPrincipal, @Query() query: QuoteDto) {
    const { price, discount, discountRate, credit, amount, currency } = await this.billing.quote(
      await this.billableTenant(user, query.tenantId),
      query.planKey,
      query.billingCycle,
    );
    return { price, discount, discountPercent: discountRate / 100, credit, amount, currency };
  }

  /** Starts a purchase and returns the hosted checkout URL to redirect to. */
  @UseGuards(PlatformAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('checkout')
  async checkout(@CurrentUser() user: PlatformPrincipal, @Body() dto: StartCheckoutDto) {
    return this.billing.startCheckout({
      tenantId: await this.billableTenant(user, dto.tenantId),
      email: user.email,
      planKey: dto.planKey,
      billingCycle: dto.billingCycle,
      provider: dto.provider,
    });
  }

  /** Called by the app when the buyer returns from PayPal approval. */
  @UseGuards(PlatformAuthGuard)
  @Post('paypal/capture')
  async capture(@CurrentUser() user: PlatformPrincipal, @Body() dto: CapturePayPalDto) {
    return this.billing.capturePayPalOrder(await this.billableTenant(user, dto.tenantId), dto.orderId);
  }

  /**
   * Finishes a checkout the mobile app started.
   *
   * The app cannot use `/checkout/complete` — that page lives in the browser,
   * with the browser's session, and the buyer comes back to the app instead.
   * It names the subscription it started and the server captures or reports,
   * whichever that provider needs.
   */
  @UseGuards(PlatformAuthGuard)
  @Post('confirm')
  async confirmCheckout(@CurrentUser() user: PlatformPrincipal, @Body() dto: ConfirmCheckoutDto) {
    return this.billing.confirmSubscription(
      await this.billableTenant(user, dto.tenantId),
      dto.subscriptionId,
    );
  }

  /**
   * Unauthenticated return-page confirmation for mobile browsers (iOS Safari /
   * Android Chrome) redirected back from Stripe/PayPal after paying from the
   * native app — avoids the "Sign in to continue" error on the return page.
   */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('confirm-return')
  async confirmReturn(@Body() body: { subscriptionId?: string; orderId?: string }) {
    if (!body?.subscriptionId || !/^[0-9a-f-]{36}$/i.test(body.subscriptionId)) {
      throw new BadRequestException('Invalid subscription reference');
    }
    return this.billing.confirmSubscriptionPublic(body.subscriptionId, body.orderId);
  }

  /**
   * Stripe's confirmation endpoint. Intentionally unauthenticated — Stripe
   * cannot hold a session — and instead verified by HMAC over the raw body,
   * which is why this handler reads `request.rawBody` rather than a DTO.
   */
  @Post('stripe/webhook')
  async stripeWebhook(@Req() request: Request & { rawBody?: Buffer }, @Headers('stripe-signature') signature?: string) {
    const raw = request.rawBody ?? Buffer.from(JSON.stringify(request.body ?? {}));
    if (await this.organizerPackages.handleWebhook(raw, signature)) return { received: true };
    return this.billing.handleStripeWebhook(raw, signature);
  }

  /** Support records a full PayPal/provider refund after completing it in that provider's dashboard. */
  @UseGuards(PlatformSuperAdminGuard)
  @Post('payments/:id/record-refund')
  recordRefund(@Param('id', ParseUUIDPipe) id: string) {
    return this.billing.recordRefund(id);
  }

  /**
   * Receipts. A couple gets their own workspace's; an organiser names a
   * wedding, or omits it to get every wedding their organisation has paid for
   * in one list, which is the view an agency actually wants.
   */
  @UseGuards(PlatformAuthGuard)
  @Get('payments')
  async payments(@CurrentUser() user: PlatformPrincipal, @Query('tenantId') tenantId?: string) {
    if (tenantId && user.role === PlatformRole.Client) {
      await this.membership.requirePurchaseAccess(user, tenantId);
      return this.billing.listForPayer(tenantId, user.email);
    }
    if (tenantId) {
      const access = await this.membership.requireBillingAccess(user, tenantId);
      return this.billing.listForTenant(access.tenant.id);
    }
    if (user.tenantId) return this.billing.listForTenant(user.tenantId);
    if (user.organizationId) return this.billing.listForOrganization(user.organizationId);
    return [];
  }

  /** Cancel at period end — access continues until the paid period runs out. */
  @UseGuards(PlatformAuthGuard)
  @Post('cancel')
  async cancel(@CurrentUser() user: PlatformPrincipal, @Body() body: { tenantId?: string }) {
    const tenantId = await this.billableTenant(user, body?.tenantId);
    await this.membership.requireBillingAccess(user, tenantId);
    await this.subscriptions.cancel(tenantId);
    return this.subscriptions.entitlement(tenantId);
  }
}
