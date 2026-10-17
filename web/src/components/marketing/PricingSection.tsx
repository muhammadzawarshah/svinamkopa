'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { formatMoney } from '@/lib/money';
import { platformApi, type BillingCycle, type Plan } from '@/lib/platform-api';
import { readPlatformToken } from '@/lib/platform-session';

const CYCLES: Array<{ key: BillingCycle; label: string; suffix: string }> = [
  { key: 'monthly', label: 'Monthly', suffix: '/month' },
  { key: 'yearly', label: 'Yearly', suffix: '/year' },
  { key: 'lifetime', label: 'One-off', suffix: 'once' },
];

function priceFor(plan: Plan, cycle: BillingCycle): number {
  if (cycle === 'monthly') return plan.priceMonthly;
  if (cycle === 'yearly') return plan.priceYearly;
  return plan.priceLifetime;
}

/** "Save 17%" beside the yearly price, computed so it stays true after the
 *  platform owner changes a rate. */
function yearlySaving(plan: Plan): string | null {
  if (!plan.priceMonthly || !plan.priceYearly) return null;
  const fullYear = plan.priceMonthly * 12;
  if (plan.priceYearly >= fullYear) return null;
  return `Save ${Math.round(((fullYear - plan.priceYearly) / fullYear) * 100)}% vs monthly`;
}

/**
 * The packages, priced from the API rather than from anything written here —
 * the platform owner changes these rates without a deploy, so a hardcoded
 * number on the marketing page would start lying the first time they did.
 */
export function PricingSection() {
  const router = useRouter();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [cycle, setCycle] = useState<BillingCycle>('yearly');
  const [error, setError] = useState('');

  useEffect(() => {
    platformApi
      .plans()
      .then(setPlans)
      .catch(() => setError('Packages could not be loaded. Please refresh.'));
  }, []);

  // Unchanged from the old page: signed in goes straight to checkout, signed
  // out signs up first and is returned to the same checkout.
  const choose = (plan: Plan) => {
    const target = `/checkout?plan=${plan.key}&cycle=${cycle}`;
    router.push(readPlatformToken() ? target : `/signup?next=${encodeURIComponent(target)}`);
  };

  return (
    <>
      <div style={{ textAlign: 'center' }}>
        <div className="lp-toggle" role="group" aria-label="Billing period">
          {CYCLES.map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={cycle === option.key}
              onClick={() => setCycle(option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="lp-lede" style={{ margin: '24px auto 0', textAlign: 'center' }}>{error}</p>}

      <div className="lp-plans">
        {plans.map((plan, index) => {
          const price = priceFor(plan, cycle);
          const saving = cycle === 'yearly' ? yearlySaving(plan) : null;
          return (
            <article key={plan.id} className={`lp-plan${plan.featured ? ' lp-plan-featured' : ''}`}>
              {plan.featured && <span className="lp-pill">Most chosen</span>}
              <span className="lp-plan-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
              <h3>{plan.name}</h3>
              <p className="lp-plan-tag">{plan.tagline}</p>

              <div className="lp-price">
                {/* A zero means this package is not sold on this cycle —
                    "€0" would read as free rather than unavailable. */}
                <b>{price > 0 ? formatMoney(price, plan.currency) : '—'}</b>
                {price > 0 && <span>{CYCLES.find((c) => c.key === cycle)?.suffix}</span>}
              </div>
              <p className="lp-price-note">
                {price > 0 ? saving ?? ' ' : `Not available as a ${cycle} plan`}
              </p>

              <ul className="lp-feats">
                <li>Unlimited events</li>
                <li>{plan.storageLimitBytes==null?'Storage allowance to be confirmed':`${plan.storageLimitBytes/1_000_000_000} GB storage per wedding`}</li>
                <li>2 days free</li>
                {(plan.highlights ?? []).map((highlight) => <li key={highlight}>{highlight}</li>)}
              </ul>

              <div className="lp-plan-foot">
                {plan.featured && <div className="lp-plan-perf" aria-hidden="true" />}
                <button
                  type="button"
                  className={`lp-btn${plan.featured ? '' : ' lp-btn-ghost'}`}
                  style={{ width: '100%' }}
                  disabled={price <= 0}
                  onClick={() => choose(plan)}
                >
                  {price > 0 ? 'Choose this package' : 'Not available'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
