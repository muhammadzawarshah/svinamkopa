'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { platformApi } from '@/lib/platform-api';
import { homePathFor, storePlatformSession } from '@/lib/platform-session';
import { AuthLegal } from './AuthShell';
import { PasswordField } from './PasswordField';
import { friendlyAuthError } from './errors';

/** The same rules SignupDto enforces. */
const RULES: Array<{ label: string; met: (value: string) => boolean }> = [
  { label: 'At least 8 characters', met: (value) => value.length >= 8 },
  { label: 'A letter', met: (value) => /[A-Za-z]/.test(value) },
  { label: 'A number', met: (value) => /\d/.test(value) },
];

/**
 * Sets a new password from an emailed link.
 *
 * The link is checked before the form is offered: asking someone to choose a
 * password and only then telling them the link expired is the worst order to
 * do it in.
 */
export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [state, setState] = useState<'checking' | 'ready' | 'dead'>('checking');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const rules = useMemo(() => RULES.map((rule) => ({ ...rule, ok: rule.met(password) })), [password]);

  useEffect(() => {
    platformApi
      .checkResetToken(token)
      .then((result) => {
        setEmail(result.email);
        setState('ready');
      })
      .catch(() => setState('dead'));
  }, [token]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await platformApi.resetPassword(token, password);
      // The API hands back a session, so there is no reason to make someone
      // who has just proved who they are sign in again.
      storePlatformSession(result.accessToken, result.user);
      router.push(homePathFor(result.user));
    } catch (resetError) {
      setError(friendlyAuthError(resetError));
      setBusy(false);
    }
  }

  if (state === 'checking') return <p className="au-intro">Checking your link…</p>;

  if (state === 'dead') {
    return (
      <div>
        <p className="au-eyebrow">Password reset</p>
        <h1 className="au-title">This link has expired.</h1>
        <p className="au-intro">
          Reset links work for one hour and can be used once. Ask for a fresh one and it will be
          with you in a moment.
        </p>
        <p style={{ marginTop: 24 }}>
          <Link href="/forgot-password" className="au-submit" style={{ textDecoration: 'none' }}>
            Send me a new link
          </Link>
        </p>
        <p className="au-alt"><Link href="/login">Back to sign in</Link></p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <p className="au-eyebrow">Password reset</p>
      <h1 className="au-title">Choose a new password.</h1>
      <p className="au-intro">
        For {email}. Signing in on your other devices will stop working until you use the new one.
      </p>

      <div aria-live="polite">
        {error && <p className="au-banner">{error}</p>}
      </div>

      <div className="au-fields">
        <div>
          <PasswordField
            id="password"
            name="password"
            label="New password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            disabled={busy}
            describedBy="password-rules"
          />
          <ul className="au-rules" id="password-rules" style={{ marginTop: 8 }}>
            {rules.map((rule) => (
              <li key={rule.label} className={`au-rule${rule.ok ? ' is-met' : ''}`}>
                <i aria-hidden="true" />
                {rule.label}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <button className="au-submit" disabled={busy}>
        {/* Both children are elements on purpose. With a bare string here,
            flipping `busy` asked React to insert the spinner and replace the
            neighbouring text node in one commit, reconciled by index with
            nothing stable to anchor to — which is what threw
            "insertBefore: the node ... is not a child of this node". */}
        {busy && <span className="au-spinner" aria-hidden="true" />}
        <span>{busy ? 'Saving…' : 'Set my new password'}</span>
      </button>

      <p className="au-alt"><Link href="/login">Back to sign in</Link></p>
      <AuthLegal />
    </form>
  );
}
