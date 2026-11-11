'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { CYCLES, priceFor } from '@/components/platform/PlanCards';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { formatMoney } from '@/lib/money';
import { platformApi, type BillingCycle, type PaymentProvider, type Plan, type PlanKey, type Quote } from '@/lib/platform-api';
import { readPlatformToken } from '@/lib/platform-session';

const PLAN_KEYS: PlanKey[] = ['memories', 'website', 'complete'];
const CYCLE_KEYS: BillingCycle[] = ['monthly', 'yearly', 'lifetime'];

function Checkout() {
  const router = useRouter();
  const params = useSearchParams();
  const planKey = params.get('plan');
  const cycleParam = params.get('cycle');
  /**
   * Which wedding is being paid for. An organiser buys per client, so the
   * workspace cannot be inferred from the account. Deliberately not called
   * `tenant`: that parameter pins the *browser* to a wedding site, and a
   * checkout must not have that side effect.
   */
  const weddingId = params.get('wedding');

  const [plan, setPlan] = useState<Plan | null>(null);
  const [providers, setProviders] = useState({ stripe: false, paypal: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<PaymentProvider | null>(null);
  const [loading, setLoading] = useState(true);
  /** Price after credit for a package still running; null until loaded. */
  const [quote, setQuote] = useState<Quote | null>(null);

  const cycle: BillingCycle = CYCLE_KEYS.includes(cycleParam as BillingCycle)
    ? (cycleParam as BillingCycle)
    : 'monthly';

  useEffect(() => {
    if (!readPlatformToken()) {
      const back = `/checkout?plan=${planKey ?? ''}&cycle=${cycle}${weddingId ? `&wedding=${weddingId}` : ''}`;
      router.replace(`/login?next=${encodeURIComponent(back)}`);
      return;
    }
    if (!PLAN_KEYS.includes(planKey as PlanKey)) {
      router.replace('/pricing');
      return;
    }
    Promise.all([
      platformApi.plans(),
      platformApi.paymentProviders().catch(() => ({ stripe: false, paypal: false })),
      // A refused quote (already on this package, or a downgrade worth less
      // than what is left) is shown in place of the pay buttons.
      platformApi.quote(planKey as PlanKey, cycle, weddingId ?? undefined).catch((quoteError: unknown) => {
        setError(quoteError instanceof Error ? quoteError.message : 'This package cannot be bought right now');
        return null;
      }),
    ])
      .then(([plans, available, priced]) => {
        setPlan(plans.find((candidate) => candidate.key === planKey) ?? null);
        setProviders(available);
        setQuote(priced);
      })
      .catch(() => setError('Checkout could not be prepared. Please try again.'))
      .finally(() => setLoading(false));
  }, [cycle, planKey, router, weddingId]);

  async function pay(provider: PaymentProvider) {
    if (!plan) return;
    setError('');
    setBusy(provider);
    try {
      const session = await platformApi.checkout({
        planKey: plan.key,
        billingCycle: cycle,
        provider,
        tenantId: weddingId ?? undefined,
      });
      // The hosted checkout is on the provider's domain, so this is a full
      // navigation rather than a client-side route change.
      // Remember which wedding this is for: PayPal returns to the completion
      // page through its own domain, which drops our query string.
      if (weddingId) sessionStorage.setItem('checkout-wedding', weddingId);
      else sessionStorage.removeItem('checkout-wedding');
      window.location.href = session.redirectUrl;
    } catch (checkoutError) {
      setError(checkoutError instanceof Error ? checkoutError.message : 'Payment could not be started');
      setBusy(null);
    }
  }

  if (loading) return <p className="pf-empty">Preparing checkout…</p>;
  if (!plan) return <p className="pf-empty">That package is not available.</p>;

  const amount = quote?.amount ?? priceFor(plan, cycle);
  const credit = quote?.credit ?? 0;
  const discount = quote?.discount ?? 0;
  const cycleLabel = CYCLES.find((option) => option.key === cycle);
  const noProviders = !providers.stripe && !providers.paypal;
  const blocked = !quote;

  return (
    <div className="pf-auth" style={{ maxWidth: 520 }}>
      <h1 className="pf-title" style={{ fontSize: 30, textAlign: 'center' }}>Confirm and pay</h1>

      <div className="pf-card" style={{ marginTop: 22 }}>
        <div className="pf-spread">
          <div>
            <h2 className="pf-card-title" style={{ fontSize: 18 }}>{plan.name}</h2>
            <p className="pf-card-sub" style={{ margin: 0 }}>{cycleLabel?.label} billing</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="pf-price-amount" style={{ fontSize: 30 }}>{formatMoney(amount, plan.currency)}</div>
            <div className="pf-price-cycle">{cycleLabel?.suffix}</div>
          </div>
        </div>

        {(credit > 0 || discount > 0) && quote && (
          <div className="pf-checkout-credit">
            <div className="pf-spread"><span>{plan.name} price</span><span>{formatMoney(quote.price, quote.currency)}</span></div>
            {discount > 0 && <div className="pf-spread"><span>Partner discount via your wedding organizer ({quote.discountPercent}%)</span><span>−{formatMoney(discount, quote.currency)}</span></div>}
            {credit > 0 && <div className="pf-spread"><span>Credit for unused time on your current package</span><span>−{formatMoney(credit, quote.currency)}</span></div>}
            <div className="pf-spread"><strong>To pay today</strong><strong>{formatMoney(amount, quote.currency)}</strong></div>
          </div>
        )}

        <ul className="pf-features" style={{ marginBottom: 6 }}>
          {(plan.highlights ?? []).slice(0, 4).map((highlight) => <li key={highlight}>{highlight}</li>)}
        </ul>
      </div>

      {error && <p className="pf-error" style={{ marginTop: 14 }}>{error}</p>}

      <div className="pf-grid" style={{ marginTop: 18 }}>
        {providers.stripe && (
          <button type="button" className="pf-btn pf-btn-primary pf-btn-block" disabled={busy !== null || blocked} onClick={() => pay('stripe')}>
            {busy === 'stripe' ? 'Opening Stripe…' : 'Pay by card'}
          </button>
        )}
        {providers.paypal && (
          <button type="button" className="pf-btn pf-btn-block" disabled={busy !== null || blocked} onClick={() => pay('paypal')}>
            {busy === 'paypal' ? 'Opening PayPal…' : 'Pay with PayPal'}
          </button>
        )}
        {noProviders && (
          <p className="pf-hint" style={{ textAlign: 'center' }}>
            No payment method is configured on this deployment yet. Add Stripe or PayPal keys to
            take payments.
          </p>
        )}
      </div>

      <p className="pf-hint" style={{ textAlign: 'center', marginTop: 16 }}>
        You are taken to {providers.stripe && providers.paypal ? 'Stripe or PayPal' : providers.stripe ? 'Stripe' : 'PayPal'} to
        pay. Your package is activated the moment the payment is confirmed.
      </p>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <PlatformShell>
      <Suspense fallback={<p className="pf-empty">Loading…</p>}>
        <Checkout />
      </Suspense>
    </PlatformShell>
  );
}
