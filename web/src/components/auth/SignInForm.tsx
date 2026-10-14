'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Mail } from 'lucide-react';
import { platformApi } from '@/lib/platform-api';
import { homePathFor, storePlatformSession } from '@/lib/platform-session';
import { AuthLegal } from './AuthShell';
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
      storePlatformSession(result.accessToken, result.user);
      // Unchanged: wherever this app already sent people after signing in.
      router.push(next ?? homePathFor(result.user));
    } catch (loginError) {
      setError(friendlyAuthError(loginError));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <p className="au-eyebrow">Welcome back</p>
      <h1 className="au-title">Sign in to your wedding.</h1>
      <p className="au-intro">
        For couples and wedding organisers. If you are a <strong>guest</strong>, you do not need an
        account — use the four-digit code on your invitation on the wedding&apos;s own site.
      </p>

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
          labelExtra={<Link href="/forgot-password">Forgot it?</Link>}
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
      </button>

      <p className="au-alt">
        New here? <Link href="/signup">Create an account</Link>
      </p>
      <AuthLegal />
    </form>
  );
}

export function SignInForm() {
  // useSearchParams needs a Suspense boundary for static rendering.
  return <Suspense fallback={<p className="au-intro">Loading…</p>}><Form /></Suspense>;
}
