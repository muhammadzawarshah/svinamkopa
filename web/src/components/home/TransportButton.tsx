'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bus, Heart, X } from 'lucide-react';
import type { WeddingOverview } from '@/lib/types';
import { FormattedText } from '@/components/FormattedText';
import { useLang } from '@/components/LanguageProvider';

const FALLBACK_TRANSPORT_DESCRIPTION =
  'On 17/07, there will be transport from Riga to the wedding place. Details will follow.';

/** Hero pill button that opens a popup with the transport information. */
export function TransportButton({ overview }: { overview: WeddingOverview }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const description = overview.transportDescription?.trim() || FALLBACK_TRANSPORT_DESCRIPTION;

  // Close on Escape while the popup is open.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const modal = open && typeof document !== 'undefined'
    ? createPortal(
        <div
          className="transport-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Transport from Riga"
          onClick={() => setOpen(false)}
        >
          <div className="transport-card" onClick={(event) => event.stopPropagation()}>
            <button className="transport-close" aria-label="Close" onClick={() => setOpen(false)}>
              <X size={18} />
            </button>
            <div className="transport-head">
              <Bus size={24} />
              <h3>{t('transport.title')}</h3>
              <Bus size={24} />
            </div>
            <FormattedText text={description} className="transport-message" />
            <Heart size={16} className="transport-heart" />
          </div>
        </div>,
        document.body,
      )
    : null;

  return (
    <>
      <button type="button" className="hero-pill" onClick={() => setOpen(true)}>
        <Bus size={17} />{t('common.transport')}
      </button>
      {modal}
    </>
  );
}
