'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Mail } from 'lucide-react';
import { platformApi, type CodeChallenge } from '@/lib/platform-api';
import { homePathFor, storePlatformSession } from '@/lib/platform-session';
import { AuthLegal } from './AuthShell';
import { CodeStep } from './CodeStep';
import { PasswordField } from './PasswordField';
import { friendlyAuthError } from './errors';

/** The same rules SignupDto and ResetWithCodeDto enforce. */
const passwordOk = (value: string) => value.length >= 8 && /[A-Za-z]/.test(value) && /\d/.test(value);

/**
 * Asks for a reset code, then takes the code and the new password together.
 *
 * The next step looks the same whether or not that address has an account —
 * telling someone "no account with that email" turns this form into a way to
 * find out who is a customer; a code entered for an unknown address just fails.
 */
export function ForgotPasswordForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [challenge, setChallenge] = useState<CodeChallenge | null>(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      setChallenge(await platformApi.forgotPassword(email));
    } catch (sendError) {
      setError(friendlyAuthError(sendError));
    } finally {
      setBusy(false);
    }
  }

  async function reset(code: string) {
    if (!challenge) return;
    if (!passwordOk(password)) throw new Error('Password must be at least 8 characters, with a letter and a number.');
    const result = await platformApi.resetPasswordWithCode(challenge.challenge, code, password);
    storePlatformSession(result.accessToken, result.user);
    router.push(homePathFor(result.user));
  }

  if (challenge) {
    return (
      <CodeStep
        challenge={challenge}
        onSubmit={reset}
        onBack={() => { setChallenge(null); setPassword(''); }}
        canSubmit={passwordOk(password)}
      >
        <PasswordField
          id="new-password"
          name="new-password"
          label="New password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
        />
        <p className="au-code-hint" style={{ margin: 0, textAlign: 'left' }}>
          At least 8 characters, with a letter and a number.
        </p>
      </CodeStep>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <p className="au-eyebrow">Password reset</p>
      <h1 className="au-title">Forgotten your password?</h1>
      <p className="au-intro">
        Type the email you signed up with and we will send you a 6-digit code to set a new one.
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
        <span>{busy ? 'Sending…' : 'Send me a code'}</span>
      </button>

      <p className="au-alt">
        Remembered it? <Link href="/login">Sign in</Link>
      </p>
      <AuthLegal />
    </form>
  );
}
