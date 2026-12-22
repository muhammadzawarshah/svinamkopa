'use client';

import { useState } from 'react';
import { useLang } from '@/components/LanguageProvider';
import { translateUiText } from '@/lib/platform-i18n';
import { formatMoney } from '@/lib/money';
import type { OrganizerPackage } from '@/lib/platform-api';
import '@/styles/organizer-credits.css';

export type OrganizerCycle = 'monthly' | 'yearly';

/** Free weddings every new organiser account starts with (matches the API's INITIAL_WEDDING_CREDITS). */
export const FREE_ORGANIZER_WEDDINGS = 2;

export function OrganizerPackageCards({ packages, choose, marketing = false, busy = null, paymentsAvailable = true, lang: selectedLang, currentPackageId = null, locked = false, discountPercent = 0, chooseFree, onFreePlan = false, initialCycle = 'monthly' }: {
  packages: OrganizerPackage[]; choose: (pack: OrganizerPackage, cycle: OrganizerCycle) => void; marketing?: boolean;
  /** Billing period selected when the cards first show. */
  initialCycle?: OrganizerCycle;
  busy?: string | null; paymentsAvailable?: boolean; lang?: 'en' | 'lv';
  /** The organiser's running plan, shown as "Current plan". */
  currentPackageId?: string | null;
  /** True while a plan is running: switching needs a cancel first. */
  locked?: boolean;
  /** The organiser's current tier discount, shown against each price. */
  discountPercent?: number;
  /** Pricing page: the Free card's button (sign up). Without it the button only shows status. */
  chooseFree?: () => void;
  /** The organiser has no paid plan, so the Free plan is what they are on. */
  onFreePlan?: boolean;
}) {
  const { lang } = useLang();
  const activeLang = selectedLang ?? lang;
  const lv = activeLang === 'lv';
  const text = (value: string) => translateUiText(activeLang, value);
  const [cycle, setCycle] = useState<OrganizerCycle>(initialCycle);
  const yearly = cycle === 'yearly';
  const hasYearly = packages.some(pack => !!pack.yearlyPrice);
  const priceOf = (pack: OrganizerPackage) => yearly ? pack.yearlyPrice ?? null : pack.price;
  /** "2 months free" style saving for the yearly price against twelve monthly payments. */
  const saving = (pack: OrganizerPackage) => {
    if (!pack.price || !pack.yearlyPrice) return 0;
    return Math.round((1 - pack.yearlyPrice / (pack.price * 12)) * 100);
  };
  const toggle = hasYearly && <div className="oc-cycle"><div className="lp-toggle oc-cycle-toggle" role="group" aria-label={lv ? 'Norēķinu periods' : 'Billing period'}>
    <button type="button" aria-pressed={!yearly} onClick={() => setCycle('monthly')}>{lv ? 'Mēnesī' : 'Monthly'}</button>
    <button type="button" aria-pressed={yearly} onClick={() => setCycle('yearly')}>{lv ? 'Gadā' : 'Yearly'}</button>
  </div></div>;
  const freeCard = <article id="package-free" key="free" className={marketing ? 'lp-plan' : 'pf-card oc-card'}>
    {marketing && <span className="lp-plan-number" aria-hidden="true">00</span>}
    <h3 className={marketing ? '' : 'pf-card-title'}>{lv ? 'Bezmaksas' : 'Free'}</h3>
    <p className={marketing ? 'lp-plan-tag' : 'pf-card-sub'}>{lv ? 'Izmēģiniet platformu ar savām pirmajām kāzām.' : 'Try the platform with your first weddings.'}</p>
    <div className={marketing ? 'lp-price' : 'oc-price'}><b>{formatMoney(0, packages[0]?.currency ?? 'EUR')}</b><span>{lv ? 'bez maksas' : 'free'}</span></div>
    <p className={marketing ? 'lp-price-note' : 'pf-hint'}>{lv ? 'Bez kartes, bez abonementa' : 'No card, no subscription'}</p>
    <ul className={marketing ? 'lp-feats' : 'pf-features'}>
      <li><strong>{lv ? `${FREE_ORGANIZER_WEDDINGS} kāzas bez maksas` : `${FREE_ORGANIZER_WEDDINGS} weddings free`}</strong></li>
      <li>{lv ? 'Vienreizēji, pie konta izveides' : 'One time, when you create your account'}</li>
      <li>{lv ? 'Uzdevumi, kalendārs un komanda' : 'Tasks, calendar and team tools'}</li>
      <li>{lv ? 'Jauniniet uz mēneša plānu jebkurā laikā' : 'Upgrade to a monthly plan any time'}</li>
    </ul>
    <div className={marketing ? 'lp-plan-foot' : 'oc-card-foot'}>
      <button type="button" className={marketing ? 'lp-btn lp-btn-ghost' : 'pf-btn pf-btn-block'} disabled={!chooseFree || busy !== null} onClick={() => chooseFree?.()}>
        {chooseFree ? (lv ? 'Sākt bez maksas' : 'Start free') : onFreePlan ? (lv ? 'Jūsu pašreizējais plāns' : 'Your current plan') : (lv ? 'Iekļauts jūsu kontā' : 'Included with your account')}
      </button>
    </div>
  </article>;
  return <div data-no-translate="true">{toggle}<div className={marketing ? 'lp-plans oc-marketing' : 'oc-grid'}>
    {freeCard}
    {packages.map((pack, index) => <article id={`package-${pack.id}`} key={pack.id} className={marketing ? `lp-plan${pack.featured ? ' lp-plan-featured' : ''}` : `pf-card oc-card${pack.featured ? ' oc-featured' : ''}`}>
      {pack.featured && <span className={marketing ? 'lp-pill' : 'pf-tag'}>{lv ? 'Komandai' : 'For teams'}</span>}
      {marketing && <span className="lp-plan-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>}
      <h3 className={marketing ? '' : 'pf-card-title'}>{text(pack.name)}</h3>
      <p className={marketing ? 'lp-plan-tag' : 'pf-card-sub'}>{text(pack.tagline ?? '')}</p>
      {(() => {
        const price = priceOf(pack);
        const off = yearly ? saving(pack) : 0;
        return <>
          <div className={`${marketing ? 'lp-price' : 'oc-price'} oc-price-strong`}>
            {price === null ? <b>{pack.unlimited ? '∞' : pack.credits}</b> : <b>{formatMoney(discountPercent > 0 ? Math.round(price * (1 - discountPercent / 100)) : price, pack.currency)}</b>}
            <span>{price === null ? (pack.unlimited ? (lv ? 'kāzas' : 'weddings') : (lv ? 'kāzas mēnesī' : 'weddings / month')) : yearly ? (lv ? '/ gadā' : '/ year') : (lv ? '/ mēnesī' : '/ month')}</span>
          </div>
          {off > 0 && <span className="oc-save">{lv ? `Ietaupiet ${off}%` : `Save ${off}%`}</span>}
          <p className={marketing ? 'lp-price-note' : 'pf-hint'}>
            {price === null ? (yearly && pack.price ? (lv ? 'Pieejams tikai ar mēneša maksu' : 'Available monthly only') : (lv ? 'Cena tiks precizēta' : 'Price to be confirmed'))
              : discountPercent > 0 ? <><s>{formatMoney(price, pack.currency)}</s> · {lv ? `${discountPercent}% partnera atlaide` : `${discountPercent}% partner discount`}</>
              : yearly ? (lv ? `Maksā reizi gadā · ${formatMoney(Math.round(price / 12), pack.currency)} mēnesī` : `Billed once a year · ${formatMoney(Math.round(price / 12), pack.currency)} a month`)
              : (lv ? 'Maksā katru mēnesi, atcel jebkurā laikā' : 'Billed monthly, cancel any time')}
          </p>
        </>;
      })()}
      <ul className={marketing ? 'lp-feats' : 'pf-features'}>
        {pack.unlimited
          ? <li><strong>{lv ? 'Neierobežots kāzu skaits' : 'Unlimited weddings'}</strong></li>
          : <><li>{yearly
              ? (lv ? `${pack.credits * 12} kāzas gadā (${pack.credits} mēnesī)` : `${pack.credits * 12} weddings a year (${pack.credits} a month)`)
              : (lv ? `${pack.credits} jaunas kāzas katru mēnesi` : `${pack.credits} new weddings every month`)}</li>
            <li>{lv ? 'Neizmantotie kredīti saglabājas' : 'Unused credits roll over'}</li></>}
        {!!pack.referralPercent && <li><strong>{lv
          ? `${pack.referralPercent}% no jūsu pāru maksājumiem tiek atskaitīti no jūsu mēneša maksas`
          : `Get ${pack.referralPercent}% of what your couples pay off your monthly fee`}</strong></li>}
        <li>{lv ? 'Atlaide par katru pāri, kas iegādājas pakotni' : 'Bigger discount as your couples subscribe'}</li>
        <li>{pack.unlimited ? (lv ? 'Visi uzdevumi, kalendārs un komandas rīki' : 'All tasks, calendar and team tools') : (lv ? 'Uzdevumi, kalendārs un komanda' : 'Tasks, calendar and team tools')}</li>
        <li>{lv ? 'Pāra vietnes pakotne atsevišķi' : 'Couple website package sold separately'}</li>
      </ul>
      <div className={marketing ? 'lp-plan-foot' : 'oc-card-foot'}>
        <button type="button" className={marketing ? `lp-btn${pack.featured ? '' : ' lp-btn-ghost'}` : `pf-btn ${currentPackageId === pack.id ? '' : 'pf-btn-primary'} pf-btn-block`} disabled={busy !== null || priceOf(pack) === null || (!marketing && (!paymentsAvailable || locked))} onClick={() => choose(pack, cycle)}>
          {busy === pack.id ? text('Opening checkout...') : marketing ? (yearly ? (lv ? 'Izvēlēties gada plānu' : 'Choose yearly plan') : (lv ? 'Izvēlēties mēneša plānu' : 'Choose monthly plan'))
            : currentPackageId === pack.id ? (lv ? 'Jūsu pašreizējais plāns' : 'Your current plan')
            : priceOf(pack) === null ? (yearly && pack.price ? (lv ? 'Tikai mēneša plāns' : 'Monthly only') : text('Pricing coming soon')) : !paymentsAvailable ? text('Purchases unavailable')
            : locked ? (lv ? 'Vispirms atceliet pašreizējo plānu' : 'Cancel current plan to switch')
            : yearly ? (lv ? 'Abonēt uz gadu' : 'Subscribe yearly') : (lv ? 'Abonēt katru mēnesi' : 'Subscribe monthly')}
        </button>
      </div>
    </article>)}
  </div></div>;
}
