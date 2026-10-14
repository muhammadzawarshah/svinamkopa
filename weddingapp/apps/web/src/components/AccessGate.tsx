'use client';

import Image from 'next/image';
import { FormEvent, useEffect, useState } from 'react';
import { KeyRound, LockKeyhole } from 'lucide-react';

const PREVIEW_SECONDS = 15;

export function AccessGate({ children }: { children: React.ReactNode }) {
  const [locked, setLocked] = useState(false);
  const [checking, setChecking] = useState(true);
  const [seconds, setSeconds] = useState(PREVIEW_SECONDS);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    fetch('/api/access', { cache: 'no-store' })
      .then((response) => response.json())
      .then((result: { authenticated: boolean; previewRemainingSeconds?: number }) => {
        if (cancelled) return;
        if (result.authenticated) {
          setChecking(false);
          return;
        }

        const remaining = Math.max(0, result.previewRemainingSeconds ?? 0);
        const startedAt = Date.now() - (PREVIEW_SECONDS - remaining) * 1000;
        setSeconds(remaining);
        setLocked(remaining === 0);
        setChecking(false);

        const timer = window.setInterval(() => {
          const next = Math.max(0, PREVIEW_SECONDS - Math.floor((Date.now() - startedAt) / 1000));
          setSeconds(next);
          if (next === 0) {
            setLocked(true);
            window.clearInterval(timer);
          }
        }, 250);

        return () => window.clearInterval(timer);
      })
      .catch(() => {
        setChecking(false);
        setLocked(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (code.length !== 4) {
      setError('Enter the complete 4-digit invitation code.');
      return;
    }

    setSubmitting(true);
    setError('');
    const response = await fetch('/api/access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    const result = (await response.json()) as { authenticated?: boolean; message?: string };
    setSubmitting(false);

    if (!response.ok || !result.authenticated) {
      setError(result.message ?? 'Invalid invitation code.');
      return;
    }

    setLocked(false);
  }

  return (
    <>
      {children}
      {!checking && !locked && seconds > 0 && (
        <div className="preview-timer"><LockKeyhole size={14} />Private preview · {seconds}s</div>
      )}
      {locked && (
        <div className="access-gate" role="dialog" aria-modal="true" aria-label="Private invitation access">
          <div className="access-gate-panel">
            <Image src="/images/app_logo.png" alt="Aija and Abhi" width={96} height={96} className="access-logo" />
            <span className="eyebrow">Private passport invitation</span>
            <h2>Welcome aboard</h2>
            <p>This celebration is private. Enter the four-digit code shared by Aija and Abhi to continue.</p>
            <form onSubmit={submit}>
              <div className="code-field"><KeyRound size={19} /><input autoFocus inputMode="numeric" pattern="[0-9]*" maxLength={4} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} placeholder="0000" aria-label="Four digit invitation code" /></div>
              {error && <div className="access-error">{error}</div>}
              <button className="primary-button" disabled={submitting}>{submitting ? 'Checking...' : 'Enter invitation'}</button>
            </form>
            <small>Access is remembered securely on this browser.</small>
          </div>
        </div>
      )}
    </>
  );
}
