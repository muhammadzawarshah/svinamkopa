'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { platformApi } from '@/lib/platform-api';
import { ConfirmDialog } from './ConfirmDialog';
import { formatDate } from '@/lib/format-date';

// Dimensions we advertise per slot — for client-side display only.
// The server validates; these are a courtesy hint shown on the card.
const SLOT_DIMS: Record<string, string> = {
  'landing-hero': '2000 × 1200',
  story:     '900 × 1200',
  hero:      '1920 × 1080',
  couple:    '800 × 1000',
  gallery_1: '1200 × 800',
  gallery_2: '1200 × 800',
  gallery_3: '1200 × 800',
};

// What the home page shows when a slot has no upload (see app/pricing/page.tsx),
// so the preview matches what visitors actually see.
const SHIPPED_IMAGE: Record<string, string> = {
  'landing-hero': '/marketing/landing/hero-phones.webp',
  story:      '/marketing/wedding/couple-laughing-bw.webp',
  detail:     '/marketing/wedding/bride-by-lake.webp',
  'ribbon-2': '/marketing/wedding/dance-by-lake.webp',
  venue:      '/marketing/wedding/twirl-by-lake.webp',
  hero:       '/marketing/wedding/couple-embrace.webp',
  'ribbon-1': '/marketing/wedding/couple-laughing.webp',
  'ribbon-3': '/marketing/wedding/couple-swings.webp',
  'ribbon-4': '/marketing/wedding/couple-rowing-boat.webp',
  'ribbon-5': '/marketing/wedding/twirl-by-lake.webp',
  auth:       '/marketing/landing/hero-sage-hd.webp',
};

const MAX_FILE_BYTES = 12 * 1024 * 1024; // 12 MB
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

type Slot = {
  key: string;
  label: string;
  hint: string;
  url: string | null;
  updatedBy: string | null;
  updatedAt: string | null;
};

/**
 * The images on the public marketing page, replaceable without a deploy.
 *
 * A slot with no upload shows the picture the product ships with; "Use the
 * default" puts it back. That is why every slot is always listed — the owner
 * needs to see the whole page, not just the parts they have touched.
 */
export function SiteImagesPanel() {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [resetTarget, setResetTarget] = useState<Slot | null>(null);

  const load = useCallback(async () => setSlots(await platformApi.marketingSlots()), []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load the images'))
      .finally(() => setLoading(false));
  }, [load]);

  async function upload(key: string, file: File) {
    // Client-side guards — the server enforces the same rules.
    if (!ALLOWED_TYPES.includes(file.type)) {
      setError('Only JPEG, PNG and WebP images can be uploaded.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError(`That file is ${(file.size / 1024 / 1024).toFixed(1)} MB — the limit is 12 MB.`);
      return;
    }
    setError('');
    setBusy(key);
    try {
      await platformApi.replaceMarketingImage(key, file);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That image could not be uploaded');
    } finally {
      setBusy(null);
    }
  }

  async function confirmReset() {
    if (!resetTarget) return;
    const { key } = resetTarget;
    setResetTarget(null);
    setBusy(key);
    try {
      await platformApi.resetMarketingImage(key);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset that image');
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return (
      <div className="pf-grid pf-grid-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="pf-card">
            <div className="pf-image-slot-preview" />
            <span className="pf-skeleton-cell" style={{ width: '60%', marginBottom: 8 }} />
            <span className="pf-skeleton-cell" style={{ width: '80%' }} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <>
      {error && (
        <div className="pf-error-panel" style={{ marginBottom: 16 }}>
          <div className="pf-error-panel-body">
            <p className="pf-error-panel-title">Upload problem</p>
            <p className="pf-error-panel-msg">{error}</p>
            <button type="button" className="pf-btn pf-btn-sm" onClick={() => setError('')}>Dismiss</button>
          </div>
        </div>
      )}

      <div className="pf-grid pf-grid-3">
        {slots.map((slot) => (
          <SlotCard
            key={slot.key}
            slot={slot}
            busy={busy === slot.key}
            dims={SLOT_DIMS[slot.key]}
            onUpload={(file) => upload(slot.key, file)}
            onReset={() => setResetTarget(slot)}
          />
        ))}
      </div>

      {/* Reset confirmation */}
      {resetTarget && (
        <ConfirmDialog
          title={`Reset "${resetTarget.label}"?`}
          body={
            <p>
              This will remove the uploaded image and restore the photograph the product ships with.
              The change takes effect on the next page load.
            </p>
          }
          confirmLabel="Use the default"
          onConfirm={confirmReset}
          onCancel={() => setResetTarget(null)}
          busy={busy === resetTarget.key}
        />
      )}
    </>
  );
}

function SlotCard({
  slot,
  busy,
  dims,
  onUpload,
  onReset,
}: {
  slot: Slot;
  busy: boolean;
  dims?: string;
  onUpload: (file: File) => void;
  onReset: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const preview = slot.url ?? SHIPPED_IMAGE[slot.key] ?? `/marketing/${slot.key}.jpg`;

  return (
    <div className="pf-card pf-image-slot">
      <div className="pf-image-slot-preview">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={preview} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        {dims && <span className="pf-image-slot-dims">{dims}</span>}
      </div>

      <h3 className="pf-card-title">{slot.label}</h3>
      <p className="pf-card-sub">{slot.hint}</p>
      <p className="pf-hint" style={{ marginTop: -8, marginBottom: 14 }}>
        {slot.url
          ? `Replaced${slot.updatedBy ? ` by ${slot.updatedBy}` : ''}${slot.updatedAt ? ` · ${formatDate(slot.updatedAt)}` : ''}`
          : 'Using the image the product ships with'}
      </p>

      <input
        ref={input}
        type="file"
        accept={ALLOWED_TYPES.join(',')}
        hidden
        aria-label={`Replace the ${slot.label} image`}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onUpload(file);
          // Reset so choosing the same file twice still fires a change event.
          e.target.value = '';
        }}
      />
      <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
        <button
          type="button"
          className="pf-btn pf-btn-sm"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {busy ? 'Uploading…' : 'Replace'}
        </button>
        {slot.url && (
          <button type="button" className="pf-btn pf-btn-sm" disabled={busy} onClick={onReset}>
            Use the default
          </button>
        )}
      </div>
    </div>
  );
}
