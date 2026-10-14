'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ExternalLink, Gift, Landmark, QrCode, X } from 'lucide-react';
import { FormattedText } from '@/components/FormattedText';
import { API_URL, resolveMedia, tenantHeaders } from '@/lib/config';
import { currencyLabel } from '@/lib/currencies';
import type { PaymentMethod } from '@/lib/types';
import { HoneymoonGiftIcon } from './icons';

function methodTypeLabel(type: PaymentMethod['type']): string {
  if (type === 'qr') return 'QR code';
  if (type === 'account') return 'Account details';
  return 'Payment link';
}

function methodName(method: PaymentMethod): string {
  return method.name?.trim() || `${methodTypeLabel(method.type)} · ${method.currency}`;
}

export function MemoriesGiftLauncher({
  className,
  showLabel = false,
  displayLabel = 'Gift',
  initialMethods,
  iconSize,
  iconVariant = 'gift',
}: {
  className?: string;
  showLabel?: boolean;
  displayLabel?: string;
  initialMethods?: PaymentMethod[];
  iconSize?: number;
  iconVariant?: 'gift' | 'honeymoon';
}) {
  const [open, setOpen] = useState(false);
  const [methods, setMethods] = useState<PaymentMethod[] | null>(initialMethods ?? null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const activeMethods = useMemo(
    () => (methods ?? []).filter((method) => method.active !== false),
    [methods],
  );
  const selected = activeMethods.find((method) => method.id === selectedId) ?? null;

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        setSelectedId(null);
      }
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  async function loadMethods() {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_URL}/wedding/payment-methods`, { headers: tenantHeaders(), cache: 'no-store' });
      if (!response.ok) throw new Error('Payment methods could not be loaded');
      setMethods((await response.json()) as PaymentMethod[]);
    } catch (loadError) {
      setMethods([]);
      setError(loadError instanceof Error ? loadError.message : 'Payment methods could not be loaded');
    } finally {
      setLoading(false);
    }
  }

  function openGiftModal() {
    setOpen(true);
    if (initialMethods === undefined && !loading) void loadMethods();
  }

  function closeModal() {
    setOpen(false);
    setSelectedId(null);
  }

  return (
    <>
      <button
        type="button"
        className={className ? `${className} mem-gift-trigger` : 'mem-gift-trigger'}
        aria-label="Gift for honeymoon"
        title="Gift for honeymoon"
        aria-haspopup="dialog"
        onClick={openGiftModal}
      >
        {iconVariant === 'honeymoon' ? <HoneymoonGiftIcon size={iconSize} /> : <Gift size={iconSize} />}
        {showLabel && <span className="mtab-label">{displayLabel}</span>}
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div className="mem-page feed-page mem-gift-overlay" role="dialog" aria-modal="true" aria-labelledby="mem-gift-title" onClick={closeModal}>
          <section className="mem-gift-modal" onClick={(event) => event.stopPropagation()}>
            <header className="mem-gift-header">
              <div>
                <span>Celebrate their next journey</span>
                <h2 id="mem-gift-title">Gift for honeymoon</h2>
              </div>
              <button type="button" aria-label="Close gift options" onClick={closeModal}><X /></button>
            </header>

            <div className="mem-gift-body">
              {loading ? (
                <p className="mem-gift-state" role="status">Loading gift options…</p>
              ) : error ? (
                <div className="mem-gift-state error" role="alert">
                  <p>{error}</p>
                  <button type="button" onClick={() => void loadMethods()}>Try again</button>
                </div>
              ) : activeMethods.length === 0 ? (
                <p className="mem-gift-state">Gift options will appear here once the couple adds them.</p>
              ) : selected ? (
                <div className="mem-gift-detail">
                  <button type="button" className="mem-gift-back" onClick={() => setSelectedId(null)}>
                    <ArrowLeft />All payment methods
                  </button>
                  <div className="mem-gift-detail-title">
                    <span className="mem-gift-detail-logo">
                      {selected.logoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={resolveMedia(selected.logoUrl)} alt="" />
                      ) : <Gift />}
                    </span>
                    <div>
                      <h3>{methodName(selected)}</h3>
                      <p>{currencyLabel(selected.currency)} · {methodTypeLabel(selected.type)}</p>
                    </div>
                  </div>

                  <div className="mem-gift-instructions">
                    {selected.type === 'link' && selected.link && (
                      <a className="mem-gift-pay-link" href={selected.link} target="_blank" rel="noreferrer">
                        <ExternalLink />Open {methodName(selected)}
                      </a>
                    )}
                    {selected.type === 'qr' && selected.qrUrl && (
                      <div className="mem-gift-qr">
                        <QrCode />
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={resolveMedia(selected.qrUrl)} alt={`${methodName(selected)} payment QR code`} />
                        <p>Scan this QR code with your payment app.</p>
                      </div>
                    )}
                    {selected.type === 'account' && selected.accountDetails && (
                      <div className="mem-gift-account">
                        <Landmark />
                        <FormattedText text={selected.accountDetails} />
                      </div>
                    )}
                    {selected.description?.trim() && (
                      <FormattedText text={selected.description} className="mem-gift-note" />
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <p className="mem-gift-intro">Choose a payment company or method to see its details.</p>
                  <div className="mem-gift-grid">
                    {activeMethods.map((method) => (
                      <button key={method.id} type="button" onClick={() => setSelectedId(method.id)}>
                        <span className="mem-gift-logo">
                          {method.logoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={resolveMedia(method.logoUrl)} alt="" />
                          ) : <Gift />}
                        </span>
                        <strong>{methodName(method)}</strong>
                        <small>{method.currency} · {methodTypeLabel(method.type)}</small>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </section>
        </div>,
        document.body,
      )}
    </>
  );
}
