'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Mail } from 'lucide-react';
import { platformApi } from '@/lib/platform-api';
import { AuthLegal } from './AuthShell';
import { friendlyAuthError } from './errors';

/**
 * Asks for a reset link.
 *
 * The confirmation is deliberately the same whether or not that address has
 * an account — telling someone "no account with that email" turns this form
 * into a way to find out who is a customer.
 */
export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await platformApi.forgotPassword(email);
      setSent(true);
    } catch (sendError) {
      setError(friendlyAuthError(sendError));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div>
        <p className="au-eyebrow">Check your email</p>
        <h1 className="au-title">On its way.</h1>
        <div aria-live="polite">
          <p className="au-banner au-banner-ok">
            If an account exists for {email}, a link to set a new password is on its way. It works
            for one hour and can be used once.
          </p>
        </div>
        <p className="au-intro">
          Nothing arrived? Check the spam folder, or{' '}
          <button type="button" className="au-inlinebtn" onClick={() => setSent(false)}>
            try a different address
          </button>.
        </p>
        <p className="au-alt"><Link href="/login">Back to sign in</Link></p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <p className="au-eyebrow">Password reset</p>
      <h1 className="au-title">Forgotten your password?</h1>
      <p className="au-intro">
        Type the email you signed up with and we will send you a link to set a new one.
      </p>

      <div aria-live="polite">
        {error && <p className="au-banner">{error}</p>}
      </div>

      <div className="au-fields">
        <div className="au-field">
          <label className="au-label" htmlFor="email">Email</label>
          <div className="au-control">
            <Mail size={15} />
            <input
              id="email"
              name="email"
              type="email"
              className="au-input"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              disabled={busy}
              required
              autoFocus
            />
          </div>
        </div>
      </div>

      <button className="au-submit" disabled={busy}>
        {/* Both children are elements on purpose. With a bare string here,
            flipping `busy` asked React to insert the spinner and replace the
            neighbouring text node in one commit, reconciled by index with
            nothing stable to anchor to — which is what threw
            "insertBefore: the node ... is not a child of this node". */}
        {busy && <span className="au-spinner" aria-hidden="true" />}
        <span>{busy ? 'Sending…' : 'Send me a link'}</span>
      </button>

      <p className="au-alt">
        Remembered it? <Link href="/login">Sign in</Link>
      </p>
      <AuthLegal />
    </form>
  );
}
