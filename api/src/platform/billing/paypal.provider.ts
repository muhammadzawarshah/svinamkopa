import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

type PayPalOrder = {
  id?: string;
  status?: string;
  links?: Array<{ rel: string; href: string }>;
  purchase_units?: Array<{ custom_id?: string; payments?: { captures?: Array<{ id: string; status: string }> } }>;
  payer?: { email_address?: string };
  message?: string;
};

/**
 * PayPal Orders v2 over `fetch`. Same reasoning as StripeProvider: three
 * endpoints (token, create order, capture order) do not justify an SDK.
 *
 * PayPal is the second option because a meaningful share of wedding customers
 * either prefer it or have no card that works with Stripe in their country.
 */
@Injectable()
export class PayPalProvider {
  private token: { value: string; expiresAt: number } | null = null;

  constructor(private readonly config: ConfigService) {}

  get configured(): boolean {
    return !!this.config.get<string>('PAYPAL_CLIENT_ID') && !!this.config.get<string>('PAYPAL_CLIENT_SECRET');
  }

  /** Sandbox unless PAYPAL_ENV is explicitly `live`, so a misconfigured
   *  deployment takes fake money rather than real money. */
  private get baseUrl(): string {
    return this.config.get<string>('PAYPAL_ENV') === 'live'
      ? 'https://api-m.paypal.com'
      : 'https://api-m.sandbox.paypal.com';
  }

  /** Client-credentials token, cached until a minute before it expires. */
  private async accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now()) return this.token.value;
    const clientId = this.config.get<string>('PAYPAL_CLIENT_ID');
    const clientSecret = this.config.get<string>('PAYPAL_CLIENT_SECRET');
    if (!clientId || !clientSecret) throw new ServiceUnavailableException('PayPal is not configured yet');

    const response = await fetch(`${this.baseUrl}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });
    const payload = (await response.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
    if (!response.ok || !payload.access_token) {
      throw new ServiceUnavailableException('PayPal authentication failed');
    }
    this.token = {
      value: payload.access_token,
      expiresAt: Date.now() + Math.max(60, (payload.expires_in ?? 32_400) - 60) * 1000,
    };
    return this.token.value;
  }

  private async call<T>(path: string, init: RequestInit & { body?: string }): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${await this.accessToken()}`,
        'Content-Type': 'application/json',
        ...init.headers,
      },
    });
    const payload = (await response.json().catch(() => ({}))) as T & { message?: string };
    if (!response.ok) throw new ServiceUnavailableException(payload.message ?? 'PayPal request failed');
    return payload;
  }

  /**
   * Creates an order and returns the approval link the buyer is sent to.
   * `custom_id` carries our subscription id so the capture can be matched back
   * without trusting anything the browser passes us.
   */
  async createOrder(input: {
    amount: number;
    currency: string;
    description: string;
    reference: string;
    returnUrl: string;
    cancelUrl: string;
  }): Promise<{ id: string; approveUrl: string }> {
    const order = await this.call<PayPalOrder>('/v2/checkout/orders', {
      method: 'POST',
      headers: { 'PayPal-Request-Id': `order_${input.reference}` },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [
          {
            reference_id: input.reference,
            custom_id: input.reference,
            description: input.description.slice(0, 127),
            amount: {
              currency_code: input.currency.toUpperCase(),
              // PayPal takes decimal strings, not the minor units we store.
              value: (input.amount / 100).toFixed(2),
            },
          },
        ],
        application_context: {
          brand_name: 'Wedding Studio',
          user_action: 'PAY_NOW',
          return_url: input.returnUrl,
          cancel_url: input.cancelUrl,
        },
      }),
    });
    const approveUrl = order.links?.find((link) => link.rel === 'approve')?.href;
    if (!order.id || !approveUrl) throw new ServiceUnavailableException('PayPal order could not be created');
    return { id: order.id, approveUrl };
  }

  /**
   * Captures an approved order. The returned `subscriptionId` comes from
   * PayPal's own copy of `custom_id`, so a buyer cannot point a real payment
   * at someone else's subscription by editing the return URL.
   */
  async captureOrder(orderId: string): Promise<{
    completed: boolean;
    captureId: string | null;
    subscriptionId: string | null;
    payerEmail: string | null;
  }> {
    const order = await this.call<PayPalOrder>(`/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
      method: 'POST',
      // PayPal rejects a capture with no body on some API versions.
      body: '{}',
    });
    const unit = order.purchase_units?.[0];
    const capture = unit?.payments?.captures?.[0];
    return {
      completed: order.status === 'COMPLETED' && capture?.status === 'COMPLETED',
      captureId: capture?.id ?? null,
      subscriptionId: unit?.custom_id ?? null,
      payerEmail: order.payer?.email_address ?? null,
    };
  }
}
