'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { ArrowRight, Mail, Users } from 'lucide-react';
import { platformApi, type CodeChallenge } from '@/lib/platform-api';
import { homePathFor, storePlatformSession } from '@/lib/platform-session';
import { AuthLegal } from './AuthShell';
import { CodeStep } from './CodeStep';
import { PasswordField } from './PasswordField';
import { friendlyAuthError } from './errors';

function Form() {
  const router = useRouter();
  const next = useSearchParams().get('next');
  const emailRef = useRef<HTMLInputElement>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<CodeChallenge | null>(null);

  useEffect(() => {
    // Desktop only: autofocus on a phone throws the keyboard up and hides the
    // page the visitor was trying to read.
    if (window.matchMedia('(pointer: fine)').matches) emailRef.current?.focus();
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await platformApi.login({ email, password });
      if ('accessToken' in result) {
        storePlatformSession(result.accessToken, result.user);
        const target = next?.startsWith('/') && !next.startsWith('//') ? next : homePathFor(result.user);
        router.push(target);
      } else setChallenge(result);
      setBusy(false);
    } catch (loginError) {
      setError(friendlyAuthError(loginError));
      setBusy(false);
    }
  }

  async function verify(code: string) {
    if (!challenge) return;
    const result = await platformApi.verifyCode(challenge.challenge, code);
    storePlatformSession(result.accessToken, result.user);
    // Unchanged: wherever this app already sent people after signing in.
    router.push(next ?? homePathFor(result.user));
  }

  if (challenge) {
    return <CodeStep challenge={challenge} onSubmit={verify} onBack={() => { setChallenge(null); setPassword(''); }} />;
  }

  return (
    <form onSubmit={submit} noValidate data-auth="login">
      <p className="au-eyebrow">YOUR WEDDING STUDIO</p>
      <h1 className="au-title">Welcome back<br /><em>to your story.</em></h1>
      <p className="au-intro">Sign in to your wedding space and pick up where you left off.</p>

      {/* One region, announced politely, for whatever the server says. */}
      <div aria-live="polite">
        {error && <p className="au-banner">{error}</p>}
      </div>

      <div className="au-fields">
        <div className="au-field">
          <label className="au-label" htmlFor="email">Email</label>
          <div className="au-control">
            <Mail size={15} />
            <input
              ref={emailRef}
              id="email"
              name="email"
              type="email"
              className="au-input"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
              disabled={busy}
              required
            />
          </div>
        </div>

        <PasswordField
          id="password"
          name="password"
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          disabled={busy}
          labelExtra={<Link href="/forgot-password">Forgot password?</Link>}
        />
      </div>

      <button className="au-submit" disabled={busy}>
        {/* Both children are elements on purpose. With a bare string here,
            flipping `busy` asked React to insert the spinner and replace the
            neighbouring text node in one commit, reconciled by index with
            nothing stable to anchor to — which is what threw
            "insertBefore: the node ... is not a child of this node". */}
        {busy && <span className="au-spinner" aria-hidden="true" />}
        <span>{busy ? 'Signing in…' : 'Sign in'}</span>
        {!busy && <ArrowRight aria-hidden="true" />}
      </button>

      <p className="au-alt">
        New here? <Link href="/signup">Create an account</Link>
      </p>
      <div className="au-guest-note"><Users aria-hidden="true" /><p><strong>Joining as a guest?</strong> Use the code on your wedding invitation. No account needed.</p></div>
      <AuthLegal />
    </form>
  );
}

export function SignInForm() {
  // useSearchParams needs a Suspense boundary for static rendering.
  return <Suspense fallback={<p className="au-intro">Loading…</p>}><Form /></Suspense>;
}
