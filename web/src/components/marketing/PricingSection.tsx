'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { translateUiText } from '@/lib/platform-i18n';
import { formatMoney } from '@/lib/money';
import { platformApi, type BillingCycle, type Plan } from '@/lib/platform-api';
import { readPlatformToken, readPlatformUser } from '@/lib/platform-session';
import type { LandingCopy } from '@/lib/landing-i18n';
import { useLandingCopy, useLandingLang } from './LandingLang';
import { OrganizerPackageCards } from '@/components/platform/OrganizerPackageCards';
import type { OrganizerPackage } from '@/lib/platform-api';

type PackagesCopy = LandingCopy['packages'];

const CYCLES: Array<{ key: BillingCycle; label: keyof PackagesCopy; suffix: keyof PackagesCopy }> = [
  { key: 'monthly', label: 'monthly', suffix: 'perMonth' },
  { key: 'yearly', label: 'yearly', suffix: 'perYear' },
  { key: 'lifetime', label: 'lifetime', suffix: 'once' },
];

function priceFor(plan: Plan, cycle: BillingCycle): number {
  if (cycle === 'monthly') return plan.priceMonthly;
  if (cycle === 'yearly') return plan.priceYearly;
  return plan.priceLifetime;
}

/** "Save 17%" beside the yearly price, computed so it stays true after the
 *  platform owner changes a rate. */
function yearlySaving(plan: Plan, copy: PackagesCopy): string | null {
  if (!plan.priceMonthly || !plan.priceYearly) return null;
  const fullYear = plan.priceMonthly * 12;
  if (plan.priceYearly >= fullYear) return null;
  return copy.save(Math.round(((fullYear - plan.priceYearly) / fullYear) * 100));
}

/**
 * The packages, priced from the API rather than from anything written here —
 * the platform owner changes these rates without a deploy, so a hardcoded
 * number on the marketing page would start lying the first time they did.
 */
export function PricingSection() {
  const router = useRouter();
  const lang = useLandingLang();
  const [audience, setAudience] = useState<'couples' | 'organizers'>('couples');
  const [organizerPackages, setOrganizerPackages] = useState<OrganizerPackage[]>([]);
  const [organizerError, setOrganizerError] = useState(false);
  const copy = useLandingCopy().packages;
  const [plans, setPlans] = useState<Plan[]>([]);
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [error, setError] = useState('');

  useEffect(() => {
    platformApi
      .plans()
      .then(setPlans)
      .catch(() => setError('loadError'));
  }, []);

  useEffect(() => {
    platformApi.organizerPackages().then(setOrganizerPackages).catch(() => setOrganizerError(true));
  }, []);

  // Unchanged from the old page: signed in goes straight to checkout, signed
  // out signs up first and is returned to the same checkout.
  const choose = (plan: Plan) => {
    const target = `/checkout?plan=${plan.key}&cycle=${cycle}`;
    router.push(readPlatformToken() ? target : `/signup?next=${encodeURIComponent(target)}`);
  };

  return (
    <>
      <div className="oc-audience"><div className="lp-toggle" role="group" aria-label={lang === 'lv' ? 'Pakotņu veids' : 'Package audience'}>
        <button type="button" aria-pressed={audience === 'couples'} onClick={() => setAudience('couples')}>{lang === 'lv' ? 'Pāriem' : 'For couples'}</button>
        <button type="button" aria-pressed={audience === 'organizers'} onClick={() => setAudience('organizers')}>{lang === 'lv' ? 'Organizatoriem' : 'For organizers'}</button>
      </div></div>
      {audience === 'organizers' ? <>
        <p className="lp-lede" style={{ textAlign: 'center', margin: '0 auto 24px' }}>{lang === 'lv' ? 'Plāni vairāku kāzu pārvaldībai — maksājiet katru mēnesi vai reizi gadā.' : 'Plans for managing multiple weddings — pay monthly or once a year.'}</p>
        {organizerError && <p role="alert">{copy.loadError}</p>}
        <OrganizerPackageCards packages={organizerPackages} marketing lang={lang}
          chooseFree={() => router.push(readPlatformUser()?.role === 'organizer_owner' ? '/organizer' : `/signup?type=organizer&next=${encodeURIComponent('/organizer')}`)}
          choose={(pack, cycle) => {
          const userTarget = `/organizer/credits?cycle=${cycle}#package-${pack.id}`;
          router.push(readPlatformUser()?.role === 'organizer_owner' ? userTarget : `/signup?type=organizer&next=${encodeURIComponent(userTarget)}`);
        }} />
      </> : <>
      <div style={{ textAlign: 'center' }}>
        <div className="lp-toggle" role="group" aria-label={copy.billingPeriod}>
          {CYCLES.map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={cycle === option.key}
              onClick={() => setCycle(option.key)}
            >
              {copy[option.label] as string}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="lp-lede" style={{ margin: '24px auto 0', textAlign: 'center' }}>{copy.loadError}</p>}

      <div className="lp-plans">
        {plans.map((plan, index) => {
          const price = priceFor(plan, cycle);
          const saving = cycle === 'yearly' ? yearlySaving(plan, copy) : null;
          return (
            <article key={plan.id} className={`lp-plan${plan.featured ? ' lp-plan-featured' : ''}`}>
              {plan.featured && <span className="lp-pill">{copy.mostChosen}</span>}
              <span className="lp-plan-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
              <h3 data-no-translate="true">{translateUiText(lang, plan.name)}</h3>
              <p className="lp-plan-tag" data-no-translate="true">{translateUiText(lang, plan.tagline ?? '')}</p>

              <div className="lp-price">
                {/* A zero means this package is not sold on this cycle —
                    "€0" would read as free rather than unavailable. */}
                <b>{price > 0 ? formatMoney(price, plan.currency) : '—'}</b>
                {price > 0 && <span>{copy[CYCLES.find((c) => c.key === cycle)?.suffix ?? 'once'] as string}</span>}
              </div>
              <p className="lp-price-note">
                {price > 0 ? saving ?? ' ' : copy.notAvailableAs(cycle)}
              </p>

              <ul className="lp-feats">
                <li>{copy.unlimitedEvents}</li>
                <li>{plan.storageLimitBytes==null?copy.storageTbc:copy.storage(plan.storageLimitBytes/1_000_000_000)}</li>
                <li>{copy.freeDays}</li>
                {(plan.highlights ?? []).map((highlight) => <li key={highlight} data-no-translate="true">{translateUiText(lang, highlight)}</li>)}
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
                  {price > 0 ? copy.choose : copy.notAvailable}
                </button>
              </div>
            </article>
          );
        })}
      </div>
      </>}
    </>
  );
}
