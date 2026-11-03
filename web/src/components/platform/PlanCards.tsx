'use client';

import { useLang } from '@/components/LanguageProvider';
import { translateUiText } from '@/lib/platform-i18n';
import { formatMoney } from '@/lib/money';
import type { BillingCycle, Plan, PlanKey } from '@/lib/platform-api';

export const CYCLES: Array<{ key: BillingCycle; label: string; suffix: string }> = [
  { key: 'monthly', label: 'Monthly', suffix: '/month' },
  { key: 'yearly', label: 'Yearly', suffix: '/year' },
  { key: 'lifetime', label: 'One-off', suffix: 'once' },
];

export function priceFor(plan: Plan, cycle: BillingCycle): number {
  if (cycle === 'monthly') return plan.priceMonthly;
  if (cycle === 'yearly') return plan.priceYearly;
  return plan.priceLifetime;
}

/** "Save 17%" next to the yearly price, computed rather than hardcoded so it
 *  stays true after the super-admin changes a rate. */
function yearlySaving(plan: Plan): string | null {
  if (!plan.priceMonthly || !plan.priceYearly) return null;
  const fullYear = plan.priceMonthly * 12;
  if (plan.priceYearly >= fullYear) return null;
  return `Save ${Math.round(((fullYear - plan.priceYearly) / fullYear) * 100)}% vs monthly`;
}

export function BillingCycleSwitch({
  cycle,
  onChange,
}: {
  cycle: BillingCycle;
  onChange: (cycle: BillingCycle) => void;
}) {
  const { lang } = useLang();
  return (
    <div data-no-translate="true" className="pf-row" style={{ justifyContent: 'center' }}>
      <div className="pf-switch" role="group" aria-label={translateUiText(lang, 'Billing period')}>
        {CYCLES.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={cycle === option.key}
            onClick={() => onChange(option.key)}
          >
            {translateUiText(lang, option.label)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function PlanCards({
  plans,
  cycle,
  currentPlan,
  ctaLabel,
  onChoose,
  busyPlan,
}: {
  plans: Plan[];
  cycle: BillingCycle;
  /** The package the viewer already owns, so its card says so instead of selling it again. */
  currentPlan?: PlanKey | null;
  ctaLabel: string;
  onChoose: (plan: Plan) => void;
  busyPlan?: PlanKey | null;
}) {
  const { lang } = useLang();
  const text = (value: string) => translateUiText(lang, value);
  return (
    <div data-no-translate="true" className="pf-grid pf-grid-3" style={{ marginTop: 28 }}>
      {plans.map((plan) => {
        const price = priceFor(plan, cycle);
        const owned = currentPlan === plan.key;
        const saving = cycle === 'yearly' ? yearlySaving(plan) : null;
        return (
          <article key={plan.id} className={`pf-card pf-plan${plan.featured ? ' pf-plan-featured' : ''}`}>
            {plan.featured && <span className="pf-ribbon">{text('Most popular')}</span>}
            <h3 className="pf-card-title" style={{ fontSize: 20 }}>{text(plan.name)}</h3>
            <p className="pf-card-sub" style={{ marginBottom: 0 }}>{text(plan.tagline ?? '')}</p>

            <div className="pf-price">
              {/* A price of zero means this package is not sold on this cycle —
                  saying "€0" would read as free rather than unavailable. */}
              <span className="pf-price-amount">{price > 0 ? formatMoney(price, plan.currency) : '—'}</span>
              {price > 0 && (
                <span className="pf-price-cycle">{text(CYCLES.find((c) => c.key === cycle)?.suffix ?? '')}</span>
              )}
            </div>
            <p className="pf-price-note">
              {text(price > 0 ? saving ?? ' ' : `Not available as a ${cycle} plan`)}
            </p>

            <ul className="pf-features">
                <li>{text('Unlimited events')}</li>
                <li>{text(plan.storageLimitBytes==null?'Storage allowance to be confirmed':`${plan.storageLimitBytes/1_000_000_000} GB storage per wedding`)}</li>
                <li>{text('2 days free')}</li>
              {(plan.highlights ?? []).map((highlight) => (
                <li key={highlight}>{text(highlight)}</li>
              ))}
            </ul>

            <button
              type="button"
              className={`pf-btn pf-btn-block${plan.featured ? ' pf-btn-primary' : ''}`}
              disabled={price <= 0 || owned || busyPlan === plan.key}
              onClick={() => onChoose(plan)}
            >
              {text(owned ? 'Your current package' : busyPlan === plan.key ? 'Opening checkout…' : ctaLabel)}
            </button>
          </article>
        );
      })}
    </div>
  );
}
