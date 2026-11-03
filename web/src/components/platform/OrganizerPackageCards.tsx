'use client';

import { useLang } from '@/components/LanguageProvider';
import { translateUiText } from '@/lib/platform-i18n';
import { formatMoney } from '@/lib/money';
import type { OrganizerPackage } from '@/lib/platform-api';
import '@/styles/organizer-credits.css';

export function OrganizerPackageCards({ packages, choose, marketing = false, busy = null, paymentsAvailable = true, lang: selectedLang }: {
  packages: OrganizerPackage[]; choose: (pack: OrganizerPackage) => void; marketing?: boolean;
  busy?: string | null; paymentsAvailable?: boolean; lang?: 'en' | 'lv';
}) {
  const { lang } = useLang();
  const activeLang = selectedLang ?? lang;
  const lv = activeLang === 'lv';
  const text = (value: string) => translateUiText(activeLang, value);
  return <div data-no-translate="true" className={marketing ? 'lp-plans oc-marketing' : 'oc-grid'}>
    {packages.map((pack, index) => <article id={`package-${pack.id}`} key={pack.id} className={marketing ? `lp-plan${pack.featured ? ' lp-plan-featured' : ''}` : `pf-card oc-card${pack.featured ? ' oc-featured' : ''}`}>
      {pack.featured && <span className={marketing ? 'lp-pill' : 'pf-tag'}>{lv ? 'Komandai' : 'For teams'}</span>}
      {marketing && <span className="lp-plan-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>}
      <h3 className={marketing ? '' : 'pf-card-title'}>{text(pack.name)}</h3>
      <p className={marketing ? 'lp-plan-tag' : 'pf-card-sub'}>{text(pack.tagline ?? '')}</p>
      <div className={marketing ? 'lp-price' : 'oc-price'}><b>{pack.credits}</b><span>{lv ? 'kredīti' : 'wedding credits'}</span></div>
      <p className={marketing ? 'lp-price-note' : 'pf-hint'}>{pack.price === null ? (lv ? 'Cena tiks precizēta' : 'Price to be confirmed') : `${formatMoney(pack.price, pack.currency)} ${lv ? 'vienreizēji' : 'one-off'}`}</p>
      <ul className={marketing ? 'lp-feats' : 'pf-features'}>
        <li>{lv ? '1 kredīts = 1 jaunas kāzas' : '1 credit = 1 new wedding'}</li>
        <li>{lv ? 'Kredītiem nav derīguma termiņa' : 'Credits never expire'}</li>
        <li>{lv ? 'Uzdevumi, kalendārs un komanda' : 'Tasks, calendar and team tools'}</li>
        <li>{lv ? 'Pāra vietnes pakotne atsevišķi' : 'Couple website package sold separately'}</li>
      </ul>
      <div className={marketing ? 'lp-plan-foot' : 'oc-card-foot'}>
        <button type="button" className={marketing ? `lp-btn${pack.featured ? '' : ' lp-btn-ghost'}` : 'pf-btn pf-btn-primary pf-btn-block'} disabled={busy !== null || (!marketing && (pack.price === null || !paymentsAvailable))} onClick={() => choose(pack)}>
          {text(busy === pack.id ? 'Opening checkout...' : marketing ? (lv ? 'Izvēlēties organizatora plānu' : 'Choose organizer package') : pack.price === null ? 'Pricing coming soon' : !paymentsAvailable ? 'Purchases unavailable' : 'Buy credits')}
        </button>
      </div>
    </article>)}
  </div>;
}
