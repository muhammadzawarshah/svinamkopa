'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Gift, Heart, X } from 'lucide-react';
import { resolveMedia } from '@/lib/config';
import { currencyLabel, currencyOf } from '@/lib/currencies';
import { FormattedText } from '@/components/FormattedText';
import { useLang } from '@/components/LanguageProvider';
import type { PaymentMethod } from '@/lib/types';

/**
 * The Send-gift popup: the guest picks a currency, then completes the gift via
 * the configured link, QR code, or account details. Only rendered when there is
 * at least one active payment method — callers handle the empty fallback.
 */
export function GiftModal({ methods, onClose }: { methods: PaymentMethod[]; onClose: () => void }) {
  const { t } = useLang();
  const active = useMemo(() => methods.filter((m) => m.active !== false), [methods]);
  const currencies = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const m of active) if (!seen.has(m.currency)) { seen.add(m.currency); list.push(m.currency); }
    return list;
  }, [active]);

  const [currency, setCurrency] = useState('');

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  const selectedCurrency = currency || currencies[0] || '';
  const shown = active.filter((m) => m.currency === selectedCurrency);

  return createPortal(
    <div className="gift-modal" role="dialog" aria-modal="true" aria-label="Send a gift" onClick={onClose}>
      <div className="gift-card" onClick={(event) => event.stopPropagation()}>
        <button className="gift-close" aria-label="Close" onClick={onClose}><X size={18} /></button>
        <div className="gift-head"><Gift size={22} /><h3>{t('gift.title')}</h3></div>
        <label className="gift-field">
          <span>{t('gift.chooseCurrency')}</span>
          <select value={selectedCurrency} onChange={(event) => setCurrency(event.target.value)}>
            {currencies.map((code) => <option key={code} value={code}>{currencyLabel(code)}</option>)}
          </select>
        </label>
        <div className="gift-methods">
          {shown.map((method) => <GiftMethod key={method.id} method={method} />)}
        </div>
        <Heart size={15} className="gift-heart" />
      </div>
    </div>,
    document.body,
  );
}

/** Renders a single payment option based on its type. */
function GiftMethod({ method }: { method: PaymentMethod }) {
  const { t } = useLang();
  const cur = currencyOf(method.currency);
  return (
    <div className="gift-method">
      {method.type === 'link' && method.link && (
        <a className="gift-pay" href={method.link} target="_blank" rel="noreferrer">
          <ExternalLink size={16} />{t('gift.pay')} {cur.code}
        </a>
      )}
      {method.type === 'qr' && method.qrUrl && (
        <div className="gift-qr">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={resolveMedia(method.qrUrl)} alt={`${cur.code} payment QR code`} />
          <span>{t('gift.scan')} {cur.name}</span>
        </div>
      )}
      {method.type === 'account' && method.accountDetails && (
        <FormattedText text={method.accountDetails} className="gift-account" />
      )}
      {method.description?.trim() && <FormattedText text={method.description} className="gift-note" />}
    </div>
  );
}
