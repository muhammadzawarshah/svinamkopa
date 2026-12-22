import { PartnerCreditsService } from '../partners/partner-credits.service';
import { PartnerDiscountsService } from '../partners/partner-discounts.service';
import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { OrganizationEntity, PaymentEntity, SubscriptionEntity, TenantEntity } from '../entities';
import { BillingCycle, PaymentProvider, PaymentStatus, PlanKey, SubscriptionStatus } from '../platform.enums';
import { PlansService } from '../plans/plans.service';
import { PayPalProvider } from './paypal.provider';
import { StripeProvider } from './stripe.provider';
import { SubscriptionsService } from './subscriptions.service';

/** Smallest charge, in minor units, worth sending to a card network. */
const MIN_CHARGE = 50;

@Injectable()
export class BillingService implements OnModuleInit {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    @InjectRepository(PaymentEntity) private readonly payments: Repository<PaymentEntity>,
    @InjectRepository(SubscriptionEntity) private readonly subscriptionRepo: Repository<SubscriptionEntity>,
    @InjectRepository(TenantEntity) private readonly tenants: Repository<TenantEntity>,
    @InjectRepository(OrganizationEntity) private readonly organizations: Repository<OrganizationEntity>,
    private readonly subscriptions: SubscriptionsService,
    private readonly plans: PlansService,
    private readonly stripe: StripeProvider,
    private readonly paypal: PayPalProvider,
    private readonly config: ConfigService,
    private readonly partnerCredits: PartnerCreditsService,
    @Optional() private readonly partnerDiscounts?: PartnerDiscountsService,
  ) {}

  /**
   * Adds the commission columns where they are missing.
   *
   * TypeORM only synchronises the schema outside production, so a deployed
   * database would otherwise be missing these and every checkout would fail on
   * the insert. Same approach AuthService uses for the columns it added.
   */
  async onModuleInit() {
    try {
      await this.organizations.query(
        'ALTER TABLE organizations ADD COLUMN IF NOT EXISTS "commissionRate" integer NOT NULL DEFAULT 0',
      );
      await this.payments.query(
        'ALTER TABLE platform_payments ADD COLUMN IF NOT EXISTS "organizationId" uuid, ' +
          'ADD COLUMN IF NOT EXISTS "commissionRate" integer NOT NULL DEFAULT 0, ' +
          'ADD COLUMN IF NOT EXISTS "commissionAmount" integer NOT NULL DEFAULT 0',
      );
    } catch (error) {
      // Database not reachable yet, or no permission to alter. Neither is
      // worth refusing to boot over — say so and carry on.
      this.logger.warn(`Could not ensure commission columns: ${String(error)}`);
    }
  }

  private get appUrl(): string {
    return (this.config.get<string>('APP_URL') ?? 'http://localhost:3000').replace(/\/$/, '');
  }

  /** Which payment buttons the checkout page should offer. */
  availableProviders() {
    return { stripe: this.stripe.configured, paypal: this.paypal.configured };
  }

  /**
   * What a purchase costs right now, after crediting a package still running.
   *
   * Switching mid-period (monthly → yearly, Memories → Complete) credits the
   * unused share of what the current package is worth, so the customer never
   * pays twice for the same days. The new package starts the moment it is
   * paid, which is why the credit is time-based rather than a flat refund.
   *
   * A lifetime package never runs out, so its full value carries over only to
   * another lifetime package; it buys nothing on a period plan.
   */
  async quote(tenantId: string, planKey: PlanKey, billingCycle: BillingCycle) {
    const plan = await this.plans.byKey(planKey);
    if (!plan.active) throw new BadRequestException('That package is no longer on sale');

    const price = this.plans.priceFor(plan, billingCycle);
    if (price <= 0) {
      throw new BadRequestException(`${plan.name} is not available on a ${billingCycle} plan`);
    }

    const current = await this.subscriptions.effective(tenantId);
    let credit = 0;
    if (current && !current.isTrial && SubscriptionsService.usable(current) && current.amount > 0) {
      if (current.planKey === planKey && current.billingCycle === billingCycle) {
        throw new BadRequestException('You already have this package');
      }
      if (current.billingCycle === BillingCycle.Lifetime) {
        credit = billingCycle === BillingCycle.Lifetime ? current.amount : 0;
      } else if (current.startedAt && current.expiresAt) {
        const start = new Date(current.startedAt).getTime();
        const end = new Date(current.expiresAt).getTime();
        const remaining = Math.min(1, Math.max(0, (end - Date.now()) / (end - start || 1)));
        credit = Math.floor(current.amount * remaining);
      }
      if (current.currency !== plan.currency) credit = 0;
    }

    // Couples who came through an organiser get the partner discount the
    // super-admin set (per organiser, else the platform default).
    const referral = this.partnerDiscounts ? await this.partnerDiscounts.coupleDiscountRate(tenantId) : { organizationId: null, rate: 0 };
    const discountRate = referral.rate;
    const discount = discountRate > 0 ? Math.round((price * discountRate) / 10_000) : 0;

    const amount = price - discount - credit;
    if (amount < MIN_CHARGE && credit === 0 && discount > 0) {
      throw new BadRequestException('Your organizer discount covers this package. Please contact support to activate it.');
    }
    // Card networks will not take a charge below roughly half a unit, and a
    // switch worth less than what is left is a downgrade better made at renewal.
    if (amount < MIN_CHARGE) {
      throw new BadRequestException(
        'Your current package still covers more than this one costs. You can switch when it ends.',
      );
    }
    return { plan, price, discount, discountRate, credit, amount, currency: plan.currency };
  }

  /**
   * Starts a purchase: a pending subscription, a pending payment, and a hosted
   * checkout at the chosen provider. Nothing is unlocked here — access is
   * granted only when the provider confirms the money, in `confirm()`.
   */
  async startCheckout(input: {
    tenantId: string;
    email: string;
    planKey: PlanKey;
    billingCycle: BillingCycle;
    provider: PaymentProvider;
  }) {
    const { plan, price, discount, discountRate, credit, amount } = await this.quote(input.tenantId, input.planKey, input.billingCycle);

    // The subscription records the package's full value — that is what a later
    // switch credits against — while the payment records what was charged.
    const subscription = await this.subscriptions.createPending({
      tenantId: input.tenantId,
      planKey: plan.key,
      billingCycle: input.billingCycle,
      provider: input.provider,
      // Net of the partner discount, so a later switch credits what the
      // package was actually worth to this couple.
      amount: price - discount,
      currency: plan.currency,
    });

    // Who, if anyone, earns on this sale — resolved before the provider is
    // called so the payment row is written complete the first time.
    const commission = await this.commissionFor(input.tenantId, amount);

    const label = `${plan.name} — ${input.billingCycle}`;
    const discountNote = discount > 0 ? `Partner discount ${discountRate / 100}% (−${(discount / 100).toFixed(2)} ${plan.currency}). ` : '';
    const description = discountNote + (credit > 0
      ? `${plan.tagline ? `${plan.tagline} ` : ''}Includes ${(credit / 100).toFixed(2)} ${plan.currency} credit from your current package.`
      : plan.tagline ?? '');
    const returnUrl = `${this.appUrl}/checkout/complete?subscription=${subscription.id}`;
    const cancelUrl = `${this.appUrl}/checkout/cancelled?subscription=${subscription.id}`;

    const { reference, redirectUrl } =
      input.provider === PaymentProvider.Stripe
        ? await this.startStripe({ plan: label, description, amount, currency: plan.currency, subscription, email: input.email, returnUrl, cancelUrl })
        : await this.startPayPal({ plan: label, amount, currency: plan.currency, subscription, returnUrl, cancelUrl });

    await this.payments.save(
      this.payments.create({
        tenantId: input.tenantId,
        subscriptionId: subscription.id,
        provider: input.provider,
        providerRef: reference,
        status: PaymentStatus.Pending,
        planKey: plan.key,
        billingCycle: input.billingCycle,
        amount,
        currency: plan.currency,
        payerEmail: input.email,
        checkoutEmail: input.email,
        discountRate,
        discountAmount: discount,
        ...commission,
      }),
    );

    return { subscriptionId: subscription.id, provider: input.provider, redirectUrl, amount, price, discount, credit, currency: plan.currency };
  }

  /**
   * The organiser's cut of one sale, frozen at the moment of checkout.
   *
   * The organiser still pays the full price — this is a record of what the
   * platform owes them, not a discount. A wedding a couple bought themselves
   * has no organisation and therefore no commission.
   *
   * Rounded to the nearest minor unit: a rate of 15% on €39.99 is not a whole
   * cent, and a fraction of a cent in a figure somebody is owed is worse than
   * a rounding rule written down.
   */
  private async commissionFor(tenantId: string, amount: number) {
    const tenant = await this.tenants.findOne({ where: { id: tenantId } }).catch(() => null);
    if (!tenant?.organizationId) return { organizationId: null, commissionRate: 0, commissionAmount: 0 };

    const organization = await this.organizations
      .findOne({ where: { id: tenant.organizationId } })
      .catch(() => null);
    const rate = organization?.commissionRate ?? 0;
    return {
      organizationId: tenant.organizationId,
      commissionRate: rate,
      commissionAmount: rate > 0 ? Math.round((amount * rate) / 10_000) : 0,
    };
  }

  private async startStripe(input: {
    plan: string;
    description: string;
    amount: number;
    currency: string;
    subscription: SubscriptionEntity;
    email: string;
    returnUrl: string;
    cancelUrl: string;
  }) {
    const session = await this.stripe.createCheckoutSession({
      amount: input.amount,
      currency: input.currency,
      productName: input.plan,
      description: input.description || undefined,
      successUrl: `${input.returnUrl}&provider=stripe&session={CHECKOUT_SESSION_ID}`,
      cancelUrl: input.cancelUrl,
      reference: input.subscription.id,
      customerEmail: input.email,
      metadata: { subscriptionId: input.subscription.id, tenantId: input.subscription.tenantId },
    });
    return { reference: session.id, redirectUrl: session.url };
  }

  private async startPayPal(input: {
    plan: string;
    amount: number;
    currency: string;
    subscription: SubscriptionEntity;
    returnUrl: string;
    cancelUrl: string;
  }) {
    const order = await this.paypal.createOrder({
      amount: input.amount,
      currency: input.currency,
      description: input.plan,
      reference: input.subscription.id,
      returnUrl: `${input.returnUrl}&provider=paypal`,
      cancelUrl: input.cancelUrl,
    });
    return { reference: order.id, redirectUrl: order.approveUrl };
  }

  /**
   * The one place a payment turns into access, shared by the Stripe webhook
   * and the PayPal capture. Idempotent by design: an already-paid payment row
   * is locked, and activation and credit rewards are idempotent, so repeated
   * callbacks grant exactly one billing period and one qualifying credit.
   */
  private async confirm(providerRef: string, extra: { payerEmail?: string | null; providerPaymentRef?: string | null } = {}) {
    return this.payments.manager.transaction(async manager => {
      const repository = manager.getRepository(PaymentEntity);
      const payment = await repository.findOne({ where: { providerRef }, lock: { mode: 'pessimistic_write' } });
      if (!payment) {
        this.logger.warn(`Payment confirmation for unknown reference ${providerRef}`);
        return null;
      }
      if (payment.status === PaymentStatus.Refunded) return payment;
      if (extra.providerPaymentRef) payment.providerPaymentRef = extra.providerPaymentRef;
      if (payment.status !== PaymentStatus.Paid) {
        payment.status = PaymentStatus.Paid;
        payment.paidAt = new Date();
      }
      if (extra.payerEmail) payment.payerEmail = extra.payerEmail;
      await repository.save(payment);
      if (payment.subscriptionId) await this.subscriptions.activate(payment.subscriptionId, providerRef, manager);
      await this.partnerCredits.rewardPayment(payment, manager);
      return payment;
    });
  }

  /** Records a full refund already completed by the provider; never issues a new refund. */
  async recordRefund(paymentId: string) {
    return this.payments.manager.transaction(async manager => {
      const payment = await manager.findOne(PaymentEntity, { where: { id: paymentId }, lock: { mode: 'pessimistic_write' } });
      if (!payment) throw new NotFoundException('Payment not found');
      if (payment.status !== PaymentStatus.Paid && payment.status !== PaymentStatus.Refunded) {
        throw new BadRequestException('Only a settled payment can be recorded as refunded');
      }
      payment.status = PaymentStatus.Refunded;
      await manager.save(payment);
      await this.partnerCredits.reverseReward(payment.id, manager);
      if (payment.subscriptionId) {
        await manager.update(SubscriptionEntity, payment.subscriptionId, { status: SubscriptionStatus.Expired, expiresAt: new Date() });
      }
      return { id: payment.id, status: PaymentStatus.Refunded };
    });
  }

  private async markFailed(providerRef: string) {
    const payment = await this.payments.findOne({ where: { providerRef } });
    if (!payment || payment.status === PaymentStatus.Paid || payment.status === PaymentStatus.Refunded) return;
    payment.status = PaymentStatus.Failed;
    await this.payments.save(payment);
  }

  /**
   * Stripe's server-to-server confirmation. This — not the browser landing on
   * the success URL — is what actually unlocks a package: the success URL is
   * just a redirect anyone can visit.
   */
  async handleStripeWebhook(rawBody: Buffer | string, signature: string | undefined) {
    const event = this.stripe.verifyWebhook(rawBody, signature) as
      | { type?: string; data?: { object?: { id?: string; payment_status?: string; payment_intent?: string; refunded?: boolean; customer_details?: { email?: string } } } }
      | null;
    if (!event) throw new BadRequestException('Invalid webhook signature');

    const session = event.data?.object;
    if (!session?.id) return { received: true };

    if (event.type === 'charge.refunded' && session.refunded && session.payment_intent) {
      const payment = await this.payments.findOne({ where: { provider: PaymentProvider.Stripe, providerPaymentRef: session.payment_intent } });
      if (!payment) throw new BadRequestException('Refund payment reference is not available yet; retry this event');
      await this.recordRefund(payment.id);
      return { received: true };
    }

    // A card is paid on `completed`; a delayed method (SEPA, bank debit) is
    // `completed` but unpaid first and only settles with `async_payment_succeeded`.
    const settled =
      (event.type === 'checkout.session.completed' && session.payment_status === 'paid') ||
      event.type === 'checkout.session.async_payment_succeeded';
    if (settled) {
      await this.confirm(session.id, { payerEmail: session.customer_details?.email ?? null, providerPaymentRef: session.payment_intent });
    } else if (event.type === 'checkout.session.async_payment_failed' || event.type === 'checkout.session.expired') {
      await this.markFailed(session.id);
    }
    return { received: true };
  }

  /**
   * PayPal has no webhook in this flow: the buyer returns from approval and
   * the server captures the order itself. The capture response is PayPal's own
   * word for the money having moved, so it is as trustworthy as a webhook.
   */
  async capturePayPalOrder(tenantId: string, orderId: string) {
    const result = await this.paypal.captureOrder(orderId);
    if (!result.completed || !result.subscriptionId) {
      await this.markFailed(orderId);
      throw new BadRequestException('PayPal did not complete this payment');
    }
    const subscription = await this.subscriptionRepo.findOne({ where: { id: result.subscriptionId } });
    // The order's custom_id must belong to the workspace asking to capture it.
    if (!subscription || subscription.tenantId !== tenantId) {
      throw new NotFoundException('This payment does not belong to your workspace');
    }
    await this.confirm(orderId, { payerEmail: result.payerEmail, providerPaymentRef: result.captureId });
    return this.subscriptions.entitlement(tenantId);
  }

  /**
   * Finishes a checkout for a buyer who never loads the web return page.
   *
   * The mobile app hands the hosted checkout to a browser and is brought back
   * to itself, so `/checkout/complete` — where a PayPal order is captured
   * today — is never opened. The app names the subscription it started and
   * this does the rest: captures the PayPal order if one is still waiting,
   * and for Stripe asks Stripe for the session in case the webhook has not
   * landed yet. The web return page calls it too, for the same reason.
   *
   * A capture that PayPal refuses (the buyer closed the page, or came back
   * before approving) is reported as still pending rather than thrown: the
   * payment row is left alone so the same order can be completed later, and
   * starting over writes a fresh subscription either way.
   */
  async confirmSubscription(tenantId: string, subscriptionId: string) {
    const payment = await this.payments.findOne({ where: { subscriptionId } });
    if (!payment) throw new NotFoundException('That checkout could not be found');
    if (payment.tenantId !== tenantId) {
      throw new NotFoundException('This payment does not belong to your workspace');
    }

    if (payment.status !== PaymentStatus.Paid && payment.provider === PaymentProvider.PayPal) {
      try {
        await this.paypal.captureOrder(payment.providerRef).then(async (result) => {
          if (result.completed && result.subscriptionId === subscriptionId) {
            await this.confirm(payment.providerRef, { payerEmail: result.payerEmail, providerPaymentRef: result.captureId });
          }
        });
      } catch (error) {
        this.logger.warn(`PayPal capture from app for ${payment.providerRef}: ${String(error)}`);
      }
    }

    if (payment.status !== PaymentStatus.Paid && payment.provider === PaymentProvider.Stripe) {
      try {
        const session = await this.stripe.retrieveCheckoutSession(payment.providerRef);
        // The session must be the one this subscription opened — the
        // reference is set server-side at creation, never by the buyer.
        if (session?.paymentStatus === 'paid' && session.reference === subscriptionId) {
          await this.confirm(payment.providerRef, { payerEmail: session.payerEmail ?? null, providerPaymentRef: session.paymentIntent });
        }
      } catch (error) {
        this.logger.warn(`Stripe session lookup for ${payment.providerRef}: ${String(error)}`);
      }
    }

    const current = await this.payments.findOne({ where: { id: payment.id } });
    return {
      status: current?.status ?? PaymentStatus.Pending,
      planKey: payment.planKey,
      billingCycle: payment.billingCycle,
      entitlement: await this.subscriptions.entitlement(tenantId),
    };
  }

  /**
   * Public return-page confirmation for mobile buyers (iOS Safari / Android Chrome)
   * who paid from the mobile app and have no web session in their phone browser.
   * Always verifies directly with Stripe/PayPal using the server-side providerRef
   * and returns only the non-sensitive payment status + plan key.
   */
  async confirmSubscriptionPublic(subscriptionId: string, orderId?: string) {
    const payment = await this.payments.findOne({ where: { subscriptionId } });
    if (!payment) throw new NotFoundException('That checkout could not be found');

    if (payment.status !== PaymentStatus.Paid && payment.provider === PaymentProvider.PayPal) {
      const ref = orderId || payment.providerRef;
      if (ref === payment.providerRef) {
        try {
          const result = await this.paypal.captureOrder(ref);
          if (result.completed && result.subscriptionId === subscriptionId) {
            await this.confirm(payment.providerRef, {
              payerEmail: result.payerEmail,
              providerPaymentRef: result.captureId,
            });
          }
        } catch (error) {
          this.logger.warn(`Public PayPal capture for ${payment.providerRef}: ${String(error)}`);
        }
      }
    }

    if (payment.status !== PaymentStatus.Paid && payment.provider === PaymentProvider.Stripe) {
      try {
        const session = await this.stripe.retrieveCheckoutSession(payment.providerRef);
        if (session?.paymentStatus === 'paid' && session.reference === subscriptionId) {
          await this.confirm(payment.providerRef, {
            payerEmail: session.payerEmail ?? null,
            providerPaymentRef: session.paymentIntent,
          });
        }
      } catch (error) {
        this.logger.warn(`Public Stripe lookup for ${payment.providerRef}: ${String(error)}`);
      }
    }

    const current = await this.payments.findOne({ where: { id: payment.id } });
    return {
      status: current?.status ?? PaymentStatus.Pending,
      planKey: payment.planKey,
      billingCycle: payment.billingCycle,
    };
  }

  /** Payment history for one workspace, newest first. */
  listForTenant(tenantId: string) {
    return this.payments.find({ where: { tenantId }, order: { createdAt: 'DESC' }, take: 100 });
  }

  /** A couple sees only their own purchases, without organiser commission details. */
  listForPayer(tenantId: string, email: string) {
    return this.payments.find({
      where: [{ tenantId, checkoutEmail: email }, { tenantId, checkoutEmail: IsNull(), payerEmail: email }],
      select: ['id', 'tenantId', 'subscriptionId', 'provider', 'providerRef', 'status', 'planKey', 'billingCycle', 'amount', 'currency', 'payerEmail', 'paidAt', 'createdAt'],
      order: { createdAt: 'DESC' }, take: 100,
    });
  }

  /**
   * Every receipt across an organiser's weddings, newest first. Joined through
   * `tenants` rather than fetched per wedding so an agency with sixty clients
   * still renders its billing page in one query.
   */
  listForOrganization(organizationId: string) {
    return this.payments
      .createQueryBuilder('p')
      .innerJoin(TenantEntity, 't', 't.id = p."tenantId"')
      .where('t."organizationId" = :organizationId', { organizationId })
      .orderBy('p.createdAt', 'DESC')
      .take(500)
      .getMany();
  }
}
