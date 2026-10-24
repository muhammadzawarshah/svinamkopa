'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { platformApi, type Entitlement } from '@/lib/platform-api';

type State = 'working' | 'done' | 'pending' | 'failed';

/**
 * Where both providers send the buyer back to.
 *
 * PayPal needs the capture to happen here — that call is what moves the money.
 * Stripe does not: the server confirms it from the webhook or by asking Stripe
 * for the session, so this page only reports what the server says. Landing
 * here is never itself treated as proof of payment.
 */
function Complete() {
  const params = useSearchParams();
  const provider = params.get('provider');
  const paypalOrderId = params.get('token');
  const subscriptionId = params.get('subscription');

  const [state, setState] = useState<State>('working');
  const [entitlement, setEntitlement] = useState<Entitlement | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function finish() {
      try {
        // Set by the checkout page when an organiser is buying for a client;
        // absent when a couple is buying for their own workspace.
        const weddingId = sessionStorage.getItem('checkout-wedding') ?? undefined;
        if (provider === 'paypal' && paypalOrderId) {
          const result = await platformApi.capturePayPal(paypalOrderId, weddingId);
          sessionStorage.removeItem('checkout-wedding');
          if (cancelled) return;
          setEntitlement(result);
          setState(result.status === 'active' ? 'done' : 'pending');
          return;
        }

        // Stripe: ask the server to confirm. It checks the session with Stripe
        // itself, so this works even before (or without) the webhook; a few
        // retries cover a payment Stripe is still settling.
        for (let attempt = 0; attempt < 5; attempt += 1) {
          const result = subscriptionId
            ? await platformApi.confirmCheckout(subscriptionId, weddingId)
            : null;
          // An organiser's purchase is read from the wedding it was for — `me`
          // only ever describes the account's own workspace.
          const current = result
            ? result.entitlement
            : weddingId
              ? (await platformApi.wedding(weddingId)).entitlement
              : (await platformApi.me()).entitlement;
          if (cancelled) return;
          setEntitlement(current);
          if (result?.status === 'paid' || (current && current.status === 'active' && !current.isTrial)) {
            sessionStorage.removeItem('checkout-wedding');
            setState('done');
            return;
          }
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
        if (!cancelled) setState('pending');
      } catch (finishError) {
        if (cancelled) return;
        setError(finishError instanceof Error ? finishError.message : 'We could not confirm the payment');
        setState('failed');
      }
    }

    void finish();
    return () => {
      cancelled = true;
    };
  }, [paypalOrderId, provider, subscriptionId]);

  return (
    <div className="pf-auth" style={{ maxWidth: 560, textAlign: 'center' }}>
      {state === 'working' && (
        <>
          <h1 className="pf-title" style={{ fontSize: 30 }}>Confirming your payment…</h1>
          <p className="pf-lede" style={{ fontSize: 15 }}>This takes a few seconds. Please do not close this page.</p>
        </>
      )}
      {state === 'done' && (
        <>
          <h1 className="pf-title" style={{ fontSize: 30 }}>You are all set 🎉</h1>
          <p className="pf-lede" style={{ fontSize: 15 }}>
            Your {entitlement?.planKey ?? ''} package is active. Everything it unlocks is
            available in your dashboard right now.
          </p>
        </>
      )}
      {state === 'pending' && (
        <>
          <h1 className="pf-title" style={{ fontSize: 30 }}>Payment received — almost there</h1>
          <p className="pf-lede" style={{ fontSize: 15 }}>
            Your bank or PayPal has not finished confirming yet. This usually clears within a
            few minutes and your package switches on by itself; nothing else is needed from you.
          </p>
        </>
      )}
      {state === 'failed' && (
        <>
          <h1 className="pf-title" style={{ fontSize: 30 }}>We could not confirm that payment</h1>
          <p className="pf-error">{error}</p>
          <p className="pf-lede" style={{ fontSize: 15 }}>
            Nothing has been charged twice — you can safely try again from your dashboard.
          </p>
        </>
      )}
      <p style={{ marginTop: 22 }}>
        <Link href="/dashboard" className="pf-btn pf-btn-primary">Go to my dashboard</Link>
      </p>
    </div>
  );
}

export default function CheckoutCompletePage() {
  return (
    <PlatformShell>
      <Suspense fallback={<p className="pf-empty">Loading…</p>}>
        <Complete />
      </Suspense>
    </PlatformShell>
  );
}
