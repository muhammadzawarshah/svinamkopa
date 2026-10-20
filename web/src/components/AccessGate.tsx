'use client';

import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { ArrowRight, KeyRound, LockKeyhole, UserRound } from 'lucide-react';
import { useLang } from '@/components/LanguageProvider';
import { AdminReturnChip } from '@/components/AdminReturnChip';
import { clearSuperAdminSession, storeAdminSession } from '@/lib/super-admin-session';
import { ensureSiteSession } from '@/lib/site-session';
import { tenantHeaders } from '@/lib/config';

const PREVIEW_SECONDS = 30;

function Botanical({ className = '' }: { className?: string }) {
  return (
    <svg className={`access-botanical ${className}`} viewBox="0 0 180 300" fill="none" aria-hidden="true">
      <path d="M25 294C48 221 65 144 144 16M65 185L19 133M89 128L157 92M115 69L87 21" stroke="currentColor" strokeWidth="1.2" />
      <g fill="currentColor" fillOpacity=".22" stroke="currentColor" strokeWidth=".6">
        <path d="M43 242C-1 232 0 202 2 190C33 198 45 214 43 242Z" />
        <path d="M50 218C88 222 108 193 111 179C77 179 57 191 50 218Z" />
        <path d="M65 185C29 180 15 151 19 133C48 140 65 160 65 185Z" />
        <path d="M77 151C105 162 138 138 144 117C112 115 89 131 77 151Z" />
        <path d="M96 113C62 103 52 72 57 58C84 70 97 88 96 113Z" />
        <path d="M106 88C135 99 158 79 170 55C135 53 117 65 106 88Z" />
        <path d="M123 51C102 51 86 38 87 21C108 24 120 35 123 51Z" />
        <path d="M135 31C129 8 147 1 157 2C162 17 148 29 135 31Z" />
      </g>
    </svg>
  );
}

/**
 * The pages that belong to one couple's wedding, and are therefore the only
 * ones a guest invitation code has anything to say about.
 *
 * Deliberately an allow-list of what to gate rather than a list of what to
 * let through. The product surface — packages, signup, the organiser console,
 * a client's invitation link, the dashboards — is not part of any wedding, and
 * listing those instead meant every page added to the product had to remember
 * to opt out. One that forgot (as `/organizer` and `/invite` did) greeted
 * paying customers with a demand for a four-digit code they have never been
 * given, on a page whose whole purpose is to sign them up.
 */
const WEDDING_PREFIXES = ['/website', '/memories', '/gallery', '/admin'];

export function AccessGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isProductPage = !WEDDING_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  const { t } = useLang();
  const [locked, setLocked] = useState(false);
  const [checking, setChecking] = useState(true);
  const [seconds, setSeconds] = useState(PREVIEW_SECONDS);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  // Name already stored for this IP (null the first time). When set, the gate
  // greets the visitor and only asks for the code.
  const [knownName, setKnownName] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    // Product pages never gate, so they must not spend a request asking.
    if (isProductPage) {
      setChecking(false);
      return;
    }
    let cancelled = false;
    let timer = 0;

    fetch('/api/access', { cache: 'no-store', headers: tenantHeaders() })
      .then((response) => response.json())
      .then(async (result: { authenticated: boolean; previewRemainingSeconds?: number; knownName?: string | null }) => {
        if (cancelled) return;
        if (result.authenticated) {
          // The gate is already open (a cookie from an earlier visit), but a
          // fresh tab holds no site session yet — so an owner would have no
          // route back to their setup. Costs a guest nothing: with no product
          // session to trade, this returns without a request.
          void ensureSiteSession();
          // Someone who is through the gate is not on a preview. Leaving the
          // counter at its initial 30 left the "Private preview · 30s" pill
          // pinned to the corner of every page, for every guest, forever —
          // counting down from a preview that had already ended.
          setSeconds(0);
          setChecking(false);
          return;
        }

        // Nobody who is already signed in to the product should be asked for a
        // password again on their own wedding. If that session can be traded
        // for this site's, the gate never appears; if it cannot, this returns
        // null and the visitor is challenged exactly as before.
        if (await ensureSiteSession()) {
          if (cancelled) return;
          // Traded a product session for this site's: through the gate, so no
          // preview is running — same reason as the authenticated branch above.
          setSeconds(0);
          setChecking(false);
          return;
        }
        if (cancelled) return;

        if (result.knownName) setKnownName(result.knownName);
        const remaining = Math.max(0, result.previewRemainingSeconds ?? 0);
        const startedAt = Date.now() - (PREVIEW_SECONDS - remaining) * 1000;
        setSeconds(remaining);
        setLocked(remaining === 0);
        setChecking(false);

        timer = window.setInterval(() => {
          const next = Math.max(0, PREVIEW_SECONDS - Math.floor((Date.now() - startedAt) / 1000));
          setSeconds(next);
          if (next === 0) {
            setLocked(true);
            window.clearInterval(timer);
          }
        }, 250);
      })
      .catch(() => {
        if (cancelled) return;
        setChecking(false);
        setLocked(true);
      });

    return () => {
      cancelled = true;
      // The countdown outlives the promise it was started in, so clearing it
      // belongs here rather than in a callback the effect never sees again.
      if (timer) window.clearInterval(timer);
    };
  }, [isProductPage]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    // First-time visitors on this IP must give a name; returning ones reuse it.
    const guestName = (knownName ?? name).trim();
    if (!knownName && guestName.length < 2) {
      setError(t('gate.enterName'));
      return;
    }
    // Guest invitations remain four digits, but organiser and super-admin
    // logins are secure passwords. The API determines which one was entered.
    if (code.length < 4) {
      setError(t('gate.enterCode'));
      return;
    }

    setSubmitting(true);
    setError('');
    const response = await fetch('/api/access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...tenantHeaders() },
      body: JSON.stringify({ code, name: guestName }),
    });
    const result = (await response.json()) as {
      authenticated?: boolean;
      message?: string;
      role?: string;
      accessToken?: string;
      permissions?: string[] | null;
    };
    setSubmitting(false);

    if (!response.ok || !result.authenticated) {
      setError(result.message ?? t('gate.invalid'));
      return;
    }

    // Organiser logins keep their session too. Dropping it here is what made
    // the admin dashboard ask for the same password a second time.
    if (result.accessToken && (result.role === 'super_admin' || result.role === 'organizer')) {
      storeAdminSession(result.accessToken, result.role, result.permissions ?? null);
    } else {
      clearSuperAdminSession();
    }

    setSeconds(0);
    setLocked(false);
  }

  if (isProductPage) return <>{children}</>;

  return (
    <>
      {children}
      {/* Owners and organisers only — it renders nothing for a guest. */}
      {!locked && <AdminReturnChip />}
      {!checking && !locked && seconds > 0 && (
        <div className="preview-timer"><LockKeyhole size={14} />{t('gate.preview')} · {seconds}s</div>
      )}
      {locked && (
        <div className="access-gate" role="dialog" aria-modal="true" aria-label="Private invitation access">
          <div className="access-gate-panel">
            <Botanical className="access-gate-leaves" />
            <div className="access-seal">
              <Image
                src="/brand/svinamkopa-logo.jpeg"
                alt="svinamkopā lv"
                width={80}
                height={80}
                className="access-logo"
                priority
              />
            </div>
            <span className="eyebrow">{t('gate.eyebrow')}</span>
            <h2>{knownName ? `${t('gate.welcomeBack')}, ${knownName}` : t('gate.welcome')}</h2>
            <p>{knownName ? t('gate.intro') : t('gate.introName')}</p>
            <form onSubmit={submit}>
              {!knownName && (
                <div className="code-field name-field">
                  <UserRound size={17} />
                  <input
                    autoFocus
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={80}
                    placeholder={t('gate.yourName')}
                    aria-label={t('gate.yourName')}
                  />
                </div>
              )}
              <div className="code-field">
                <KeyRound size={17} />
                <input
                  autoFocus={!!knownName}
                  type="password"
                  maxLength={200}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  placeholder="Invitation code or admin password"
                  aria-label="Invitation code or administrator password"
                />
              </div>
              {error && <div className="access-error">{error}</div>}
              <button className="primary-button" disabled={submitting}>
                <span>{submitting ? t('gate.checking') : t('gate.enter')}</span>
                {!submitting && <ArrowRight size={16} aria-hidden="true" />}
              </button>
            </form>
            <small>{t('gate.remembered')}</small>
          </div>
        </div>
      )}
    </>
  );
}
