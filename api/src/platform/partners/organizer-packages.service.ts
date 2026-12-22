import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager } from 'typeorm';
import { PlatformRole } from '../platform.enums';
import type { PlatformPrincipal } from '../auth/platform-user.decorator';
import { StripeProvider, invoiceMetadata, invoicePaymentIntent, invoicePeriodEnd, invoiceSubscriptionId, type StripeInvoice } from '../billing/stripe.provider';
import { PartnerCreditsService } from './partner-credits.service';
import { PartnerDiscountsService } from './partner-discounts.service';
import { UpdateOrganizerPackageDto } from './organizer-packages.dto';

/** Legacy one-off credit bundle, kept for history and refunds. */
type Purchase = { id: string; organizationId: string; packageName: string; credits: number; amount: number; currency: string; status: string; providerRef: string | null; providerPaymentRef: string | null; createdAt: string };
/** One monthly organiser subscription. */
type SubscriptionRow = {
  id: string; organizationId: string; packageId: string; packageName: string; credits: number; amount: number; currency: string;
  status: 'pending' | 'active' | 'past_due' | 'cancelled' | 'failed'; cancelAtPeriodEnd: boolean; cycle?: Cycle; currentPeriodEnd: string | null;
  providerRef: string | null; stripeSubscriptionId: string | null; createdAt: string;
};
type StripeSubscription = { id: string; status?: string; cancel_at_period_end?: boolean; current_period_end?: number; items?: { data?: Array<{ current_period_end?: number }> }; metadata?: Record<string, string> };
type StripeObject = {
  id?: string; object?: string; mode?: string; status?: string; payment_status?: string; payment_intent?: string; refunded?: boolean;
  subscription?: string | null; invoice?: string | null; client_reference_id?: string; metadata?: Record<string, string>;
};
type StripeEvent = { type?: string; data?: { object?: StripeObject } };

const KIND = 'organizer_subscription';
type Cycle = 'monthly' | 'yearly';
/** Wedding credits one paid invoice adds: a yearly invoice covers twelve months. */
const creditsPerInvoice = (row: { credits: number; cycle?: Cycle }) => row.cycle === 'yearly' ? row.credits * 12 : row.credits;
const LIVE = ['active', 'past_due'];

/** Packages carry the referral share in basis points; the apps read a percent. */
const withPercent = (pack: { referralRate?: number }) => ({ ...pack, referralPercent: (pack.referralRate ?? 0) / 100 });

function subscriptionPeriodEnd(sub: StripeSubscription): Date | null {
  const end = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
  return end ? new Date(end * 1000) : null;
}

@Injectable()
export class OrganizerPackagesService {
  private readonly logger = new Logger(OrganizerPackagesService.name);

  constructor(private readonly db: DataSource, private readonly config: ConfigService,
    private readonly stripe: StripeProvider, private readonly credits: PartnerCreditsService,
    private readonly discounts: PartnerDiscountsService) {}

  async list(all = false) {
    const rows = await this.db.query(`SELECT * FROM organizer_packages ${all ? '' : 'WHERE active=true'} ORDER BY "sortOrder",id`);
    return rows.map(withPercent);
  }

  async update(id: string, dto: UpdateOrganizerPackageDto) {
    const fields = ['name', 'tagline', 'credits', 'price', 'yearlyPrice', 'currency', 'active', 'featured', 'unlimited'] as const;
    const entries: string[] = fields.filter(key => dto[key] !== undefined);
    // Null is meaningful only for an undecided price, never for required fields.
    if (entries.some(key => key !== 'price' && key !== 'yearlyPrice' && dto[key as keyof UpdateOrganizerPackageDto] === null)) throw new BadRequestException('Required package fields cannot be empty');
    if (dto.referralPercent !== undefined && !(dto.referralPercent >= 0 && dto.referralPercent <= 100)) throw new BadRequestException('Referral share must be between 0% and 100%');
    if (dto.currency && !/^[a-z]{3}$/i.test(dto.currency)) throw new BadRequestException('Use a three-letter currency code');
    if (dto.name !== undefined && !dto.name?.trim()) throw new BadRequestException('Enter a package name');
    return this.db.transaction(async manager => {
      const [pack] = await manager.query('SELECT * FROM organizer_packages WHERE id=$1 FOR UPDATE', [id]);
      if (!pack) throw new NotFoundException('Organizer package not found');
      const values: unknown[] = entries.map(key => key === 'currency' ? dto.currency!.toUpperCase() : key === 'name' ? dto.name!.trim() : dto[key as keyof UpdateOrganizerPackageDto]);
      if (dto.referralPercent !== undefined) { entries.push('referralRate'); values.push(Math.round(dto.referralPercent * 100)); }
      if (entries.length) {
        await manager.query(`UPDATE organizer_packages SET ${entries.map((key, i) => `"${key}"=$${i + 2}`).join(',')} WHERE id=$1`, [id, ...values]);
      }
      const [saved] = await manager.query('SELECT * FROM organizer_packages WHERE id=$1', [id]);
      return withPercent(saved);
    });
  }

  private organization(user: PlatformPrincipal) {
    if (user.role !== PlatformRole.OrganizerOwner || !user.organizationId) throw new ForbiddenException('Only organizer account owners can manage the organizer subscription');
    return user.organizationId;
  }

  /**
   * Purchase history in one list: monthly subscriptions (shown with the
   * monthly price) and any legacy one-off credit bundles. The mobile app reads
   * this shape, so subscription rows report `paid` once they are running.
   */
  async purchases(user: PlatformPrincipal) {
    const organizationId = this.organization(user);
    const [subs, legacy] = await Promise.all([
      this.db.query(`SELECT s.id,s."packageName",s.credits,s.amount,s.currency,s.status,s."createdAt",s.cycle,COALESCE(p.unlimited,false) AS unlimited
        FROM organizer_subscriptions s LEFT JOIN organizer_packages p ON p.id=s."packageId"
        WHERE s."organizationId"=$1 AND s.status<>'failed' ORDER BY s."createdAt" DESC LIMIT 50`, [organizationId]),
      this.db.query('SELECT id,"packageName",credits,amount,currency,status,"createdAt" FROM organizer_credit_purchases WHERE "organizationId"=$1 ORDER BY "createdAt" DESC LIMIT 100', [organizationId]),
    ]);
    const mapped = subs.map((row: SubscriptionRow) => ({ ...row, kind: 'subscription', status: row.status === 'pending' ? 'pending' : row.status === 'cancelled' ? 'cancelled' : 'paid' }));
    return [...mapped, ...legacy.map((row: Purchase) => ({ ...row, kind: 'one_off' }))]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  private async current(organizationId: string, querier: Pick<EntityManager, 'query'> = this.db): Promise<SubscriptionRow | null> {
    const [row] = await querier.query(`SELECT * FROM organizer_subscriptions WHERE "organizationId"=$1 AND status IN ('active','past_due','cancelled')
      ORDER BY (status IN ('active','past_due')) DESC, "createdAt" DESC LIMIT 1`, [organizationId]);
    return row ?? null;
  }

  /** The organiser's plan, discount progress and recent monthly invoices. */
  async subscription(organizationId: string) {
    const [current, discount, invoices, [earned]] = await Promise.all([
      this.current(organizationId),
      this.discounts.organizerDiscount(organizationId),
      this.db.query(`SELECT "invoiceId" AS id,credits,"listAmount","amountPaid","discountRate","referralCredit",currency,"periodEnd",status,"createdAt"
        FROM organizer_subscription_invoices WHERE "organizationId"=$1 ORDER BY "createdAt" DESC LIMIT 24`, [organizationId]),
      this.db.query('SELECT COALESCE(SUM(amount),0)::int AS total FROM organizer_referral_commissions WHERE "organizationId"=$1', [organizationId]),
    ]);
    const [pack] = current ? await this.db.query('SELECT unlimited,"referralRate" FROM organizer_packages WHERE id=$1', [current.packageId]) : [];
    const referralRate = pack?.referralRate ?? 0;
    const live = !!current && LIVE.includes(current.status);
    const pending = live && referralRate > 0 ? (await this.pendingReferrals(current, referralRate)).total : 0;
    return {
      current: current && { id: current.id, packageId: current.packageId, packageName: current.packageName, credits: current.credits, amount: current.amount,
        currency: current.currency, status: current.status, cancelAtPeriodEnd: current.cancelAtPeriodEnd, currentPeriodEnd: current.currentPeriodEnd, createdAt: current.createdAt,
        cycle: current.cycle ?? 'monthly',
        unlimited: pack?.unlimited === true },
      discount,
      // Referral share: what the organiser's couples have earned towards the next monthly fee.
      referral: { percent: live ? referralRate / 100 : 0, pending, earned: earned?.total ?? 0, currency: current?.currency ?? 'EUR' },
      invoices: invoices.map((row: { discountRate: number }) => ({ ...row, discountPercent: row.discountRate / 100 })),
    };
  }

  mySubscription(user: PlatformPrincipal) { return this.subscription(this.organization(user)); }

  /** Starts a monthly subscription for a package at hosted Stripe Checkout. */
  async checkout(user: PlatformPrincipal, packageId: string, cycle: Cycle = 'monthly') {
    const organizationId = this.organization(user);
    if (!this.stripe.configured) throw new ServiceUnavailableException('Subscriptions are not available yet. Please contact support.');
    const { row, discountRate, unlimited } = await this.db.transaction(async manager => {
      await this.credits.lock(manager, organizationId);
      const live = await manager.query(`SELECT id FROM organizer_subscriptions WHERE "organizationId"=$1 AND status IN ('active','past_due') LIMIT 1`, [organizationId]);
      if (live.length) throw new ConflictException('You already have an active monthly plan. Cancel it first; it stays active until the end of the paid month.');
      const [pack] = await manager.query('SELECT * FROM organizer_packages WHERE id=$1 AND active=true FOR SHARE', [packageId]);
      if (!pack) throw new NotFoundException('Organizer package not available');
      const price = cycle === 'yearly' ? pack.yearlyPrice : pack.price;
      if (!price) throw new BadRequestException(cycle === 'yearly' ? 'Yearly billing is not available for this package yet' : 'The price for this package has not been set yet');
      // An abandoned earlier attempt must not activate a second plan later.
      await manager.query(`UPDATE organizer_subscriptions SET status='failed',"updatedAt"=now() WHERE "organizationId"=$1 AND status='pending'`, [organizationId]);
      const [row] = await manager.query(`INSERT INTO organizer_subscriptions ("organizationId","packageId","packageName",credits,amount,currency,cycle)
        VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`, [organizationId, pack.id, pack.name, pack.credits, price, pack.currency, cycle]);
      const { rate } = await this.discounts.organizerDiscount(organizationId, manager);
      return { row: row as SubscriptionRow, discountRate: rate, unlimited: pack.unlimited === true };
    });
    const appUrl = this.config.get<string>('APP_URL', 'http://localhost:3000').replace(/\/$/, '');
    try {
      const couponId = discountRate > 0 ? await this.stripe.ensurePercentCoupon(discountRate) : undefined;
      const session = await this.stripe.createSubscriptionCheckout({
        amount: row.amount, currency: row.currency, interval: cycle === 'yearly' ? 'year' : 'month',
        productName: `${row.packageName} (${cycle}) - ${unlimited ? 'unlimited weddings' : cycle === 'yearly' ? `${row.credits * 12} weddings per year` : `${row.credits} weddings per month`}`,
        description: cycle === 'yearly'
          ? 'Organizer yearly plan. Renews every year; cancel any time. Couple website packages are purchased separately.'
          : 'Organizer monthly plan. Renews every month; cancel any time. Couple website packages are purchased separately.',
        successUrl: `${appUrl}/organizer/credits?subscription=${row.id}`,
        cancelUrl: `${appUrl}/organizer/credits?cancelled=1`, reference: row.id, couponId,
        metadata: { kind: KIND, subscriptionRowId: row.id, organizationId }, customerEmail: user.email,
      });
      await this.db.query('UPDATE organizer_subscriptions SET "providerRef"=$2 WHERE id=$1', [row.id, session.id]);
      // `purchaseId` keeps the existing mobile app working unchanged.
      return { purchaseId: row.id, subscriptionId: row.id, redirectUrl: session.url };
    } catch (error) {
      await this.db.query("UPDATE organizer_subscriptions SET status='failed' WHERE id=$1 AND status='pending'", [row.id]);
      throw error;
    }
  }

  /**
   * Called when the organiser returns from Checkout (web or app). Accepts a
   * subscription id, or a legacy one-off purchase id from before monthly plans.
   */
  async confirm(user: PlatformPrincipal, id: string) {
    const organizationId = this.organization(user);
    const [row] = await this.db.query('SELECT * FROM organizer_subscriptions WHERE id=$1 AND "organizationId"=$2', [id, organizationId]);
    if (row) {
      if (row.status === 'pending' && row.providerRef) {
        const session = await this.stripe.retrieveSubscriptionSession(row.providerRef);
        if (session.reference === row.id && session.status === 'complete') await this.settleSession(row, session.subscription, session.invoice);
      }
      const [current] = await this.db.query('SELECT status FROM organizer_subscriptions WHERE id=$1', [id]);
      const status = current.status === 'active' ? 'paid' : current.status;
      return { status, subscriptionStatus: current.status, ...(await this.credits.summary(organizationId)) };
    }
    const [purchase] = await this.db.query('SELECT * FROM organizer_credit_purchases WHERE id=$1 AND "organizationId"=$2', [id, organizationId]);
    if (!purchase) throw new NotFoundException('Subscription not found');
    if (purchase.status === 'pending' && purchase.providerRef) await this.settleLegacy(purchase);
    const [current] = await this.db.query('SELECT status FROM organizer_credit_purchases WHERE id=$1', [id]);
    return { status: current.status, ...(await this.credits.summary(organizationId)) };
  }

  async cancel(user: PlatformPrincipal, resume = false) {
    const organizationId = this.organization(user);
    const current = await this.current(organizationId);
    if (!current || !LIVE.includes(current.status) || !current.stripeSubscriptionId) throw new BadRequestException('There is no active monthly plan to change');
    const sub = await this.stripe.cancelSubscriptionAtPeriodEnd(current.stripeSubscriptionId, !resume);
    await this.db.query('UPDATE organizer_subscriptions SET "cancelAtPeriodEnd"=$2,"currentPeriodEnd"=COALESCE($3,"currentPeriodEnd"),"updatedAt"=now() WHERE id=$1',
      [current.id, !resume, subscriptionPeriodEnd(sub)]);
    return this.subscription(organizationId);
  }

  /** Super-admin: end an organiser's plan immediately. */
  async adminCancel(organizationId: string) {
    const current = await this.current(organizationId);
    if (!current || !LIVE.includes(current.status)) throw new BadRequestException('This organiser has no active monthly plan');
    if (current.stripeSubscriptionId) await this.stripe.cancelSubscriptionNow(current.stripeSubscriptionId);
    await this.db.query(`UPDATE organizer_subscriptions SET status='cancelled',"cancelAtPeriodEnd"=false,"currentPeriodEnd"=now(),"updatedAt"=now() WHERE id=$1`, [current.id]);
    return this.subscription(organizationId);
  }

  /** Links the Stripe subscription to our row and grants the first month. */
  private async settleSession(row: SubscriptionRow, stripeSubscriptionId: string | null | undefined, invoiceId: string | null | undefined) {
    if (!stripeSubscriptionId) return;
    await this.activate(row, stripeSubscriptionId);
    if (invoiceId) await this.grantInvoice(await this.stripe.retrieveInvoice(invoiceId));
  }

  private async activate(row: SubscriptionRow, stripeSubscriptionId: string) {
    try {
      await this.db.query(`UPDATE organizer_subscriptions SET status='active',"stripeSubscriptionId"=$2,"updatedAt"=now()
        WHERE id=$1 AND (status='pending' OR status='failed') `, [row.id, stripeSubscriptionId]);
    } catch (error) {
      // Two checkouts paid at once: keep the first plan, stop the second renewing.
      if ((error as { code?: string }).code !== '23505') throw error;
      this.logger.warn(`Organizer ${row.organizationId} paid a second plan; cancelling its renewal`);
      await this.db.query(`UPDATE organizer_subscriptions SET status='cancelled',"stripeSubscriptionId"=$2,"cancelAtPeriodEnd"=true,"updatedAt"=now() WHERE id=$1`, [row.id, stripeSubscriptionId]);
      await this.stripe.cancelSubscriptionAtPeriodEnd(stripeSubscriptionId).catch(() => undefined);
    }
  }

  private async rowForInvoice(invoice: StripeInvoice): Promise<SubscriptionRow | null> {
    const stripeSubscriptionId = invoiceSubscriptionId(invoice);
    const metadata = invoiceMetadata(invoice);
    if (stripeSubscriptionId) {
      const [row] = await this.db.query('SELECT * FROM organizer_subscriptions WHERE "stripeSubscriptionId"=$1', [stripeSubscriptionId]);
      if (row) return row;
    }
    if (metadata.kind === KIND && metadata.subscriptionRowId) {
      const [row] = await this.db.query('SELECT * FROM organizer_subscriptions WHERE id=$1', [metadata.subscriptionRowId]);
      if (row && stripeSubscriptionId && !row.stripeSubscriptionId) await this.activate(row, stripeSubscriptionId);
      return row ?? null;
    }
    return null;
  }

  /** One paid month: record the invoice once and add that month's wedding credits. */
  private async grantInvoice(invoice: StripeInvoice) {
    if (invoice.status !== 'paid') return false;
    const row = await this.rowForInvoice(invoice);
    if (!row) return false;
    const listAmount = invoice.subtotal ?? row.amount;
    const amountPaid = invoice.amount_paid ?? listAmount;
    const [{ referral }] = await this.db.query('SELECT COALESCE(SUM(amount),0)::int AS referral FROM organizer_referral_commissions WHERE "invoiceId"=$1', [invoice.id]);
    const referralCredit = Math.min(referral, Math.max(0, listAmount - amountPaid));
    const discountRate = listAmount > 0 ? Math.max(0, Math.round(((listAmount - amountPaid - referralCredit) / listAmount) * 10000)) : 0;
    const periodEnd = invoicePeriodEnd(invoice);
    // Unlimited plans need no credits: weddings are free while the plan is live.
    const [pack] = await this.db.query('SELECT unlimited FROM organizer_packages WHERE id=$1', [row.packageId]);
    const credits = pack?.unlimited ? 0 : creditsPerInvoice(row);
    await this.db.transaction(async manager => {
      await this.credits.lock(manager, row.organizationId, true);
      const inserted = await manager.query(`INSERT INTO organizer_subscription_invoices ("invoiceId","subscriptionId","organizationId",credits,"listAmount","amountPaid","discountRate",currency,"paymentIntent","periodEnd","referralCredit")
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT ("invoiceId") DO NOTHING RETURNING "invoiceId"`,
        [invoice.id, row.id, row.organizationId, credits, listAmount, amountPaid, discountRate, (invoice.currency ?? row.currency).toUpperCase(), invoicePaymentIntent(invoice), periodEnd, referralCredit]);
      if (!inserted.length) return;
      if (credits > 0) {
        await manager.query(`INSERT INTO organizer_credit_history ("organizationId","entryKey",amount,reason,note)
          VALUES ($1,$2,$3,'subscription',$4) ON CONFLICT ("entryKey") DO NOTHING`,
          [row.organizationId, `subscription-invoice:${invoice.id}`, credits, row.packageName]);
      }
      await manager.query(`UPDATE organizer_subscriptions SET "currentPeriodEnd"=GREATEST(COALESCE("currentPeriodEnd",$2),$2),
        status=CASE WHEN status='past_due' THEN 'active' ELSE status END,"updatedAt"=now() WHERE id=$1`, [row.id, periodEnd ?? new Date()]);
    });
    return true;
  }

  /**
   * Couple payments not yet counted towards this organiser's referral share:
   * paid, unrefunded package purchases for weddings the organiser created,
   * since the plan started, in the plan's currency.
   */
  private async pendingReferrals(row: SubscriptionRow, rate: number) {
    if (rate <= 0) return { payments: [] as Array<{ id: string; amount: number; share: number }>, total: 0 };
    const rows: Array<{ id: string; amount: number }> = await this.db.query(`SELECT p.id,p.amount FROM platform_payments p
      JOIN tenants t ON t.id=p."tenantId" AND t."organizationId"=$1
      WHERE p."organizationId"=$1 AND p.status='paid' AND p.amount>0 AND upper(p.currency)=upper($2)
        AND COALESCE(p."paidAt",p."createdAt")>=$3
        AND NOT EXISTS (SELECT 1 FROM organizer_referral_commissions c WHERE c."paymentId"=p.id)`,
      [row.organizationId, row.currency, row.createdAt]);
    const payments = rows.map(p => ({ ...p, share: Math.round((p.amount * rate) / 10000) }));
    return { payments, total: payments.reduce((sum, p) => sum + p.share, 0) };
  }

  /**
   * Before Stripe charges a renewal: the organiser's tier discount, plus (on
   * plans with a referral share, e.g. Agency) that share of what their couples
   * paid since the last renewal. Anything above the monthly fee is not carried over.
   */
  private async discountRenewal(invoice: StripeInvoice) {
    if (invoice.status !== 'draft' || invoice.billing_reason !== 'subscription_cycle') return;
    const row = await this.rowForInvoice(invoice);
    if (!row) return;
    // A redelivered event must not discount the invoice twice.
    const done = await this.db.query('SELECT 1 FROM organizer_referral_commissions WHERE "invoiceId"=$1 LIMIT 1', [invoice.id]);
    if (done.length) return;
    const [pack] = await this.db.query('SELECT "referralRate" FROM organizer_packages WHERE id=$1', [row.packageId]);
    const referralRate = pack?.referralRate ?? 0;
    const [{ rate }, referrals] = await Promise.all([
      this.discounts.organizerDiscount(row.organizationId),
      this.pendingReferrals(row, referralRate),
    ]);
    if (!referrals.total) {
      if (rate > 0) await this.stripe.discountDraftInvoice(invoice.id, await this.stripe.ensurePercentCoupon(rate));
      return;
    }
    const list = invoice.subtotal ?? row.amount;
    const tierOff = Math.round((list * rate) / 10000);
    const referralOff = Math.min(referrals.total, list - tierOff);
    const amountOff = tierOff + referralOff;
    if (amountOff <= 0) return;
    const currency = invoice.currency ?? row.currency;
    const coupon = await this.stripe.ensureAmountCoupon(`partner_inv_${invoice.id}`, amountOff, currency,
      referralOff > 0 ? `Referral share${rate > 0 ? ' + partner discount' : ''}` : 'Partner discount');
    await this.stripe.discountDraftInvoice(invoice.id, coupon);
    // Spread what was actually taken off across the payments, so the record matches the invoice.
    let left = referralOff;
    for (const payment of referrals.payments) {
      const amount = Math.min(payment.share, left);
      left -= amount;
      await this.db.query(`INSERT INTO organizer_referral_commissions ("paymentId","organizationId","subscriptionId","invoiceId","paymentAmount",rate,amount,currency)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT ("paymentId") DO NOTHING`,
        [payment.id, row.organizationId, row.id, invoice.id, payment.amount, referralRate, amount, currency.toUpperCase()]);
    }
  }

  private async syncSubscription(sub: StripeSubscription, deleted: boolean) {
    const [row] = await this.db.query('SELECT * FROM organizer_subscriptions WHERE "stripeSubscriptionId"=$1', [sub.id]);
    if (!row) return false;
    const status = deleted || sub.status === 'canceled' || sub.status === 'incomplete_expired' ? 'cancelled'
      : sub.status === 'past_due' || sub.status === 'unpaid' ? 'past_due' : sub.status === 'active' || sub.status === 'trialing' ? 'active' : row.status;
    await this.db.query(`UPDATE organizer_subscriptions SET status=$2,"cancelAtPeriodEnd"=$3,"currentPeriodEnd"=COALESCE($4,"currentPeriodEnd"),"updatedAt"=now() WHERE id=$1`,
      [row.id, status, !!sub.cancel_at_period_end && status !== 'cancelled', subscriptionPeriodEnd(sub)]);
    return true;
  }

  private async settleLegacy(purchase: Purchase) {
    const session = await this.stripe.retrieveCheckoutSession(purchase.providerRef!);
    if (!session || session.paymentStatus !== 'paid') return;
    if (session.reference !== purchase.id || session.amount !== purchase.amount || session.currency?.toUpperCase() !== purchase.currency) {
      throw new BadRequestException('Credit payment does not match this purchase');
    }
    await this.db.transaction(async manager => {
      await this.credits.lock(manager, purchase.organizationId);
      const [current] = await manager.query('SELECT status FROM organizer_credit_purchases WHERE id=$1 FOR UPDATE', [purchase.id]);
      if (current.status !== 'pending') return;
      await manager.query(`INSERT INTO organizer_credit_history ("organizationId","entryKey",amount,reason,"paymentId")
        VALUES ($1,$2,$3,'purchase',$4) ON CONFLICT ("entryKey") DO NOTHING`, [purchase.organizationId, `purchase:${purchase.id}`, purchase.credits, purchase.id]);
      await manager.query(`UPDATE organizer_credit_purchases SET status='paid',"providerPaymentRef"=$2 WHERE id=$1`, [purchase.id, session.paymentIntent ?? null]);
    });
  }

  /** A refunded month takes its credits back; the ledger keeps both entries. */
  private async refund(paymentIntent: string): Promise<boolean> {
    const [invoice] = await this.db.query('SELECT * FROM organizer_subscription_invoices WHERE "paymentIntent"=$1', [paymentIntent]);
    if (invoice) {
      await this.db.transaction(async manager => {
        await manager.query('SELECT id FROM organizations WHERE id=$1 FOR UPDATE', [invoice.organizationId]);
        const [current] = await manager.query('SELECT status FROM organizer_subscription_invoices WHERE "invoiceId"=$1 FOR UPDATE', [invoice.invoiceId]);
        if (current.status !== 'paid') return;
        if (invoice.credits > 0) {
          await manager.query(`INSERT INTO organizer_credit_history ("organizationId","entryKey",amount,reason)
            VALUES ($1,$2,$3,'subscription_refund') ON CONFLICT ("entryKey") DO NOTHING`, [invoice.organizationId, `subscription-refund:${invoice.invoiceId}`, -invoice.credits]);
        }
        await manager.query(`UPDATE organizer_subscription_invoices SET status='refunded' WHERE "invoiceId"=$1`, [invoice.invoiceId]);
      });
      return true;
    }
    const [purchase] = await this.db.query('SELECT * FROM organizer_credit_purchases WHERE "providerPaymentRef"=$1', [paymentIntent]);
    if (!purchase) return false;
    await this.db.transaction(async manager => {
      // Refunds must also work for a suspended organization.
      await manager.query('SELECT id FROM organizations WHERE id=$1 FOR UPDATE', [purchase.organizationId]);
      const [current] = await manager.query('SELECT status FROM organizer_credit_purchases WHERE id=$1 FOR UPDATE', [purchase.id]);
      if (current.status !== 'paid') return;
      await manager.query(`INSERT INTO organizer_credit_history ("organizationId","entryKey",amount,reason,"paymentId")
        VALUES ($1,$2,$3,'purchase_refund',$4) ON CONFLICT ("entryKey") DO NOTHING`, [purchase.organizationId, `purchase-refund:${purchase.id}`, -purchase.credits, purchase.id]);
      await manager.query("UPDATE organizer_credit_purchases SET status='refunded' WHERE id=$1", [purchase.id]);
    });
    return true;
  }

  /**
   * Shares the signed Stripe webhook with couple payments. Returns true when
   * the event belonged to an organiser plan; otherwise the couple flow runs.
   *
   * The Stripe webhook endpoint must send: checkout.session.completed,
   * checkout.session.expired, invoice.created, invoice.paid,
   * invoice.payment_failed, customer.subscription.updated,
   * customer.subscription.deleted and charge.refunded.
   */
  async handleWebhook(raw: Buffer, signature?: string): Promise<boolean> {
    const event = this.stripe.verifyWebhook(raw, signature) as StripeEvent | null;
    if (!event) throw new BadRequestException('Invalid webhook signature');
    const object = event.data?.object;
    if (!object?.id) return false;
    switch (event.type) {
      case 'charge.refunded':
        return !!(object.refunded && object.payment_intent) && this.refund(object.payment_intent);
      case 'invoice.created':
        await this.discountRenewal(object as unknown as StripeInvoice);
        return !!(await this.rowForInvoice(object as unknown as StripeInvoice));
      case 'invoice.paid':
        return this.grantInvoice(object as unknown as StripeInvoice);
      case 'invoice.payment_failed': {
        const row = await this.rowForInvoice(object as unknown as StripeInvoice);
        if (row && row.status === 'active') await this.db.query(`UPDATE organizer_subscriptions SET status='past_due',"updatedAt"=now() WHERE id=$1`, [row.id]);
        return !!row;
      }
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        return this.syncSubscription(object as unknown as StripeSubscription, event.type === 'customer.subscription.deleted');
    }
    if (object.metadata?.kind === KIND) {
      const [row] = await this.db.query('SELECT * FROM organizer_subscriptions WHERE "providerRef"=$1', [object.id]);
      if (!row) throw new BadRequestException('Subscription reference is not available yet; retry this event');
      if (event.type === 'checkout.session.completed') await this.settleSession(row, object.subscription, object.invoice);
      if (event.type === 'checkout.session.expired') await this.db.query("UPDATE organizer_subscriptions SET status='failed' WHERE id=$1 AND status='pending'", [row.id]);
      return true;
    }
    if (object.metadata?.kind !== 'organizer_credits') return false;
    const [purchase] = await this.db.query('SELECT * FROM organizer_credit_purchases WHERE "providerRef"=$1', [object.id]);
    if (!purchase) throw new BadRequestException('Credit payment reference is not available yet; retry this event');
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') await this.settleLegacy(purchase);
    if (event.type === 'checkout.session.expired' || event.type === 'checkout.session.async_payment_failed') {
      await this.db.query("UPDATE organizer_credit_purchases SET status='failed' WHERE id=$1 AND status='pending'", [purchase.id]);
    }
    return true;
  }
}
