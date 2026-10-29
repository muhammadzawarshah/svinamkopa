'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react';
import { platformApi, type CodeChallenge } from '@/lib/platform-api';
import { friendlyAuthError } from './errors';

const COPY: Record<CodeChallenge['purpose'], { eyebrow: string; title: ReactNode; intro: string; submit: string }> = {
  signup: {
    eyebrow: 'CONFIRM YOUR EMAIL',
    title: <>One last step<br /><em>to your story.</em></>,
    intro: 'We sent a 6-digit code to',
    submit: 'Confirm and continue',
  },
  login: {
    eyebrow: 'TWO-STEP SIGN IN',
    title: <>Check your<br /><em>inbox.</em></>,
    intro: 'For your security, we sent a 6-digit sign-in code to',
    submit: 'Verify and sign in',
  },
  reset: {
    eyebrow: 'PASSWORD RESET',
    title: <>Choose a new<br /><em>password.</em></>,
    intro: 'Enter the 6-digit code we sent to',
    submit: 'Set new password',
  },
};

/**
 * The second step of sign-up, sign-in and password reset: the six-digit code
 * from the email. `onSubmit` exchanges it for whatever the step finishes with;
 * `children` lets the reset form add its new-password field above the button.
 */
export function CodeStep({
  challenge,
  onSubmit,
  onBack,
  children,
  canSubmit = true,
}: {
  challenge: CodeChallenge;
  onSubmit: (code: string) => Promise<void>;
  onBack: () => void;
  children?: ReactNode;
  canSubmit?: boolean;
}) {
  const copy = COPY[challenge.purpose];
  const inputRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(challenge.resendInSeconds);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((seconds) => seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (code.length !== 6) {
      setError('Enter the 6-digit code from the email.');
      return;
    }
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await onSubmit(code);
    } catch (verifyError) {
      setError(friendlyAuthError(verifyError));
      setBusy(false);
    }
  }

  async function resend() {
    setError('');
    setNotice('');
    try {
      const result = await platformApi.resendCode(challenge.challenge);
      setWait(result.resendInSeconds);
      setCode('');
      setNotice('A new code is on its way. The previous one no longer works.');
      inputRef.current?.focus();
    } catch (resendError) {
      setError(friendlyAuthError(resendError));
    }
  }

  return (
    <form onSubmit={submit} noValidate data-auth="code">
      <p className="au-eyebrow">{copy.eyebrow}</p>
      <h1 className="au-title">{copy.title}</h1>
      <p className="au-intro">
        {copy.intro} <strong>{challenge.email}</strong>. It works for {challenge.expiresInMinutes} minutes.
      </p>

      <div aria-live="polite">
        {error && <p className="au-banner">{error}</p>}
        {notice && <p className="au-banner au-banner-ok">{notice}</p>}
      </div>

      <div className="au-fields">
        <div className="au-field">
          <label className="au-label" htmlFor="otp-code">6-digit code</label>
          <div className="au-control au-code-control">
            <ShieldCheck size={16} />
            <input
              ref={inputRef}
              id="otp-code"
              name="code"
              className="au-input au-code-input"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              placeholder="••••••"
              disabled={busy}
              required
            />
          </div>
        </div>
        {children}
      </div>

      <button className="au-submit" disabled={busy || code.length !== 6 || !canSubmit}>
        {busy && <span className="au-spinner" aria-hidden="true" />}
        <span>{busy ? 'Checking…' : copy.submit}</span>
        {!busy && <ArrowRight aria-hidden="true" />}
      </button>

      <p className="au-alt au-code-actions">
        {wait > 0 ? (
          <span>Send a new code in {wait}s</span>
        ) : (
          <button type="button" className="au-inlinebtn" onClick={resend}>Send a new code</button>
        )}
        <span aria-hidden="true">·</span>
        <button type="button" className="au-inlinebtn au-back" onClick={onBack}>
          <ArrowLeft size={13} aria-hidden="true" /> Back
        </button>
      </p>
      <p className="au-code-hint">Can&apos;t find it? Check your spam folder. The email comes from support@svinamkopa.lv.</p>
    </form>
  );
}
