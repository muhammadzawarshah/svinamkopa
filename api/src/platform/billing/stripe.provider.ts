import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';

const STRIPE_API = 'https://api.stripe.com/v1';

/**
 * The invoice fields this product reads. Stripe moved several of them between
 * API versions (2025 "basil" nests subscription details under `parent` and
 * payment intents under `payments`), so both shapes are typed and read.
 */
export type StripeInvoice = {
  id: string;
  status?: string;
  billing_reason?: string;
  amount_paid?: number;
  subtotal?: number;
  currency?: string;
  subscription?: string | null;
  payment_intent?: string | null;
  subscription_details?: { metadata?: Record<string, string> } | null;
  parent?: { subscription_details?: { subscription?: string; metadata?: Record<string, string> } | null } | null;
  payments?: { data?: Array<{ payment?: { payment_intent?: string } }> };
  lines?: { data?: Array<{ period?: { end?: number } }> };
};

export function invoiceSubscriptionId(invoice: StripeInvoice): string | null {
  return invoice.parent?.subscription_details?.subscription ?? invoice.subscription ?? null;
}
export function invoiceMetadata(invoice: StripeInvoice): Record<string, string> {
  return invoice.parent?.subscription_details?.metadata ?? invoice.subscription_details?.metadata ?? {};
}
export function invoicePaymentIntent(invoice: StripeInvoice): string | null {
  return invoice.payment_intent ?? invoice.payments?.data?.[0]?.payment?.payment_intent ?? null;
}
export function invoicePeriodEnd(invoice: StripeInvoice): Date | null {
  const end = Math.max(0, ...(invoice.lines?.data ?? []).map(line => line.period?.end ?? 0));
  return end ? new Date(end * 1000) : null;
}

/**
 * A deliberately small Stripe client built on `fetch`.
 *
 * The product needs three calls (create and read a Checkout Session, verify
 * a webhook), and the official SDK is a large dependency with its own release
 * cadence. Both endpoints are stable, form-encoded, and easy to get right.
 */
@Injectable()
export class StripeProvider {
  constructor(private readonly config: ConfigService) {}

  get configured(): boolean {
    return !!this.config.get<string>('STRIPE_SECRET_KEY');
  }

  private secretKey(): string {
    const key = this.config.get<string>('STRIPE_SECRET_KEY');
    if (!key) throw new ServiceUnavailableException('Card payments are not configured yet');
    return key;
  }

  /**
   * Hosted Checkout in `payment` mode — a single charge per billing period
   * rather than a Stripe-managed recurring subscription. The period a customer
   * bought is tracked on our own subscription row, which keeps monthly, yearly
   * and lifetime on one code path and avoids mirroring Stripe Price objects
   * for prices the super-admin can change at any moment.
   */
  async createCheckoutSession(input: {
    amount: number;
    currency: string;
    productName: string;
    description?: string;
    successUrl: string;
    cancelUrl: string;
    reference: string;
    metadata: Record<string, string>;
    customerEmail?: string;
  }): Promise<{ id: string; url: string }> {
    const body = new URLSearchParams({
      mode: 'payment',
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      client_reference_id: input.reference,
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': input.currency.toLowerCase(),
      'line_items[0][price_data][unit_amount]': String(input.amount),
      'line_items[0][price_data][product_data][name]': input.productName,
    });
    if (input.description) {
      body.set('line_items[0][price_data][product_data][description]', input.description);
    }
    if (input.customerEmail) body.set('customer_email', input.customerEmail);
    for (const [key, value] of Object.entries(input.metadata)) body.set(`metadata[${key}]`, value);

    const response = await fetch(`${STRIPE_API}/checkout/sessions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.secretKey()}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        // Retrying a failed create must never open a second checkout for the
        // same purchase attempt, and our subscription id is unique per attempt.
        'Idempotency-Key': `checkout_${input.reference}`,
      },
      body,
    });
    const payload = (await response.json().catch(() => ({}))) as {
      id?: string;
      url?: string;
      error?: { message?: string };
    };
    if (!response.ok || !payload.id || !payload.url) {
      throw new ServiceUnavailableException(payload.error?.message ?? 'Stripe checkout could not be started');
    }
    return { id: payload.id, url: payload.url };
  }

  /**
   * Reads a Checkout Session straight from Stripe.
   *
   * The webhook is the normal confirmation, but it can arrive late, be
   * misconfigured, or never reach a development machine at all. Asking Stripe
   * directly is just as authoritative — the answer comes from Stripe over our
   * secret key, not from the browser — so a buyer who has paid is never left
   * waiting on a webhook to switch their package on.
   */
  async retrieveCheckoutSession(sessionId: string): Promise<{
    id: string;
    paymentStatus?: string;
    reference?: string;
    payerEmail?: string;
    paymentIntent?: string;
    amount?: number;
    currency?: string;
  } | null> {
    const response = await fetch(`${STRIPE_API}/checkout/sessions/${encodeURIComponent(sessionId)}`, {
      headers: { Authorization: `Bearer ${this.secretKey()}` },
    });
    if (!response.ok) return null;
    const payload = (await response.json().catch(() => ({}))) as {
      id?: string;
      payment_status?: string;
      amount_total?: number;
      currency?: string;
      payment_intent?: string;
      client_reference_id?: string;
      customer_details?: { email?: string };
    };
    if (!payload.id) return null;
    return {
      id: payload.id,
      paymentStatus: payload.payment_status,
      reference: payload.client_reference_id,
      payerEmail: payload.customer_details?.email,
      paymentIntent: payload.payment_intent,
      amount: payload.amount_total,
      currency: payload.currency,
    };
  }

  /** Form-encoded call to the Stripe API; throws with Stripe's own message. */
  private async call<T>(method: 'GET' | 'POST' | 'DELETE', path: string, params?: URLSearchParams, idempotencyKey?: string): Promise<T> {
    const response = await fetch(`${STRIPE_API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.secretKey()}`,
        ...(params ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: params,
    });
    const payload = (await response.json().catch(() => ({}))) as T & { error?: { message?: string; code?: string } };
    if (!response.ok) {
      const error = new ServiceUnavailableException(payload.error?.message ?? 'Stripe request failed') as ServiceUnavailableException & { stripeCode?: string };
      error.stripeCode = payload.error?.code;
      throw error;
    }
    return payload;
  }

  /**
   * Hosted Checkout in `subscription` mode: Stripe charges the card every
   * month until the subscription is cancelled. Used for organiser packages,
   * whose price is fixed for the life of one subscription.
   */
  async createSubscriptionCheckout(input: {
    amount: number; currency: string; productName: string; description?: string;
    successUrl: string; cancelUrl: string; reference: string;
    metadata: Record<string, string>; customerEmail?: string; couponId?: string; interval?: 'month' | 'year';
  }): Promise<{ id: string; url: string }> {
    const body = new URLSearchParams({
      mode: 'subscription',
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      client_reference_id: input.reference,
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': input.currency.toLowerCase(),
      'line_items[0][price_data][unit_amount]': String(input.amount),
      'line_items[0][price_data][recurring][interval]': input.interval ?? 'month',
      'line_items[0][price_data][product_data][name]': input.productName,
    });
    if (input.description) body.set('line_items[0][price_data][product_data][description]', input.description);
    if (input.customerEmail) body.set('customer_email', input.customerEmail);
    if (input.couponId) body.set('discounts[0][coupon]', input.couponId);
    for (const [key, value] of Object.entries(input.metadata)) {
      body.set(`metadata[${key}]`, value);
      body.set(`subscription_data[metadata][${key}]`, value);
    }
    const session = await this.call<{ id?: string; url?: string }>('POST', '/checkout/sessions', body, `checkout_${input.reference}`);
    if (!session.id || !session.url) throw new ServiceUnavailableException('Stripe checkout could not be started');
    return { id: session.id, url: session.url };
  }

  /** A subscription-mode Checkout Session, with the ids needed to settle it. */
  async retrieveSubscriptionSession(sessionId: string) {
    const session = await this.call<{ id: string; status?: string; payment_status?: string; client_reference_id?: string; subscription?: string | null; invoice?: string | null }>(
      'GET', `/checkout/sessions/${encodeURIComponent(sessionId)}`);
    return { id: session.id, status: session.status, paymentStatus: session.payment_status, reference: session.client_reference_id,
      subscription: session.subscription ?? null, invoice: session.invoice ?? null };
  }

  retrieveInvoice(invoiceId: string) {
    return this.call<StripeInvoice>('GET', `/invoices/${encodeURIComponent(invoiceId)}`);
  }

  /**
   * A reusable one-invoice percentage coupon. The id is derived from the rate
   * so the same discount never creates a second coupon in the dashboard.
   */
  async ensurePercentCoupon(rateBasisPoints: number): Promise<string> {
    const id = `partner_${rateBasisPoints}bp`;
    try {
      await this.call('GET', `/coupons/${id}`);
    } catch {
      const body = new URLSearchParams({ id, duration: 'once', percent_off: (rateBasisPoints / 100).toFixed(2), name: `Partner discount ${(rateBasisPoints / 100).toFixed(2).replace(/\.?0+$/, '')}%` });
      try { await this.call('POST', '/coupons', body); }
      catch (error) { if ((error as { stripeCode?: string }).stripeCode !== 'resource_already_exists') throw error; }
    }
    return id;
  }

  /** A one-time fixed-amount coupon for one invoice (tier discount plus referral share). */
  async ensureAmountCoupon(id: string, amountOff: number, currency: string, name: string): Promise<string> {
    const body = new URLSearchParams({ id, duration: 'once', amount_off: String(amountOff), currency: currency.toLowerCase(), name: name.slice(0, 40) });
    try { await this.call('POST', '/coupons', body); }
    catch (error) { if ((error as { stripeCode?: string }).stripeCode !== 'resource_already_exists') throw error; }
    return id;
  }

  /** Puts a coupon on a draft renewal invoice before Stripe finalises it. */
  async discountDraftInvoice(invoiceId: string, couponId: string) {
    await this.call('POST', `/invoices/${encodeURIComponent(invoiceId)}`, new URLSearchParams({ 'discounts[0][coupon]': couponId }));
  }

  /** Stops renewal; the paid month stays usable until it ends. */
  async cancelSubscriptionAtPeriodEnd(subscriptionId: string, cancel = true) {
    return this.call<{ id: string; cancel_at_period_end?: boolean; current_period_end?: number; items?: { data?: Array<{ current_period_end?: number }> } }>(
      'POST', `/subscriptions/${encodeURIComponent(subscriptionId)}`, new URLSearchParams({ cancel_at_period_end: String(cancel) }));
  }

  /** Ends a subscription immediately (admin action). */
  async cancelSubscriptionNow(subscriptionId: string) {
    await this.call('DELETE', `/subscriptions/${encodeURIComponent(subscriptionId)}`);
  }

  /**
   * Verifies a webhook against `STRIPE_WEBHOOK_SECRET`.
   *
   * Anyone can POST to a public webhook URL, so an unverified body must never
   * be allowed to activate a subscription. The signature covers
   * `timestamp.rawBody`, which is why the route needs the untouched raw body
   * rather than the parsed JSON — re-serialising changes the bytes and the
   * comparison then fails for legitimate events.
   */
  verifyWebhook(rawBody: Buffer | string, signatureHeader: string | undefined): unknown | null {
    const secret = this.config.get<string>('STRIPE_WEBHOOK_SECRET');
    if (!secret || !signatureHeader) return null;

    const parts = Object.fromEntries(
      signatureHeader.split(',').map((part) => {
        const [key, ...rest] = part.split('=');
        return [key.trim(), rest.join('=')];
      }),
    ) as { t?: string; v1?: string };
    if (!parts.t || !parts.v1) return null;

    // Reject anything older than five minutes: a signature stays valid
    // forever otherwise, so a captured request could be replayed at will.
    const age = Math.abs(Date.now() / 1000 - Number(parts.t));
    if (!Number.isFinite(age) || age > 300) return null;

    const payload = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
    const expected = createHmac('sha256', secret).update(`${parts.t}.${payload}`).digest('hex');
    const received = Buffer.from(parts.v1, 'utf8');
    const computed = Buffer.from(expected, 'utf8');
    if (received.length !== computed.length || !timingSafeEqual(received, computed)) return null;

    try {
      return JSON.parse(payload);
    } catch {
      return null;
    }
  }
}
