import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';

const STRIPE_API = 'https://api.stripe.com/v1';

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
