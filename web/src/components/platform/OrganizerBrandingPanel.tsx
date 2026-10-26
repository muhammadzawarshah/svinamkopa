'use client';

import Image from 'next/image';
import { useState } from 'react';
import { platformApi } from '@/lib/platform-api';
import { resolveMedia } from '@/lib/config';
import { BRANDING_UPDATED_EVENT, DEFAULT_LOGO } from '@/components/brand/WeddingLogo';

export function OrganizerBrandingPanel({ initialLogo }: { initialLogo?: string | null }) {
  const [logo, setLogo] = useState(initialLogo ?? null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function save(file?: File, reset = false) {
    if (!reset && !file) return;
    setError(''); setMessage('');
    if (file && file.size > 5 * 1024 * 1024) { setError('Choose a logo smaller than 5 MB.'); return; }
    setBusy(true);
    try {
      const result = reset ? await platformApi.resetOrganizationLogo() : await platformApi.uploadOrganizationLogo(file!);
      setLogo(result.logoUrl);
      window.dispatchEvent(new Event(BRANDING_UPDATED_EVENT));
      setMessage(reset ? 'Original logo restored.' : 'Your logo is saved.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save the logo'); }
    finally { setBusy(false); }
  }
  return <section className="ow-branding" aria-label="Your business logo">
    <Image src={logo ? resolveMedia(logo) : DEFAULT_LOGO} alt="Your current logo" width={64} height={64} sizes="64px" unoptimized={!!logo} />
    <div><h2>Your logo</h2><p>Shown in your workspace and on your weddings. A wedding logo set in Wedding settings takes priority.</p>
      <div className="ow-branding-actions"><label className="ow-btn ow-btn-quiet">
        {busy ? 'Saving?' : 'Upload logo'}
        <input aria-label="Upload your business logo" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy}
          onChange={e => { void save(e.target.files?.[0]); e.target.value = ''; }} />
      </label><button type="button" className="ow-btn ow-btn-quiet" disabled={busy || !logo} onClick={() => void save(undefined, true)}>Use original logo</button>
      <small>PNG, JPEG or WebP ? Up to 5 MB</small></div>
      {message && <p role="status">{message}</p>}{error && <p className="ow-error" role="alert">{error}</p>}
    </div>
  </section>;
}
