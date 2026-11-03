'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ArrowRight, ArrowLeft } from 'lucide-react';
import { platformApi, type CodeChallenge } from '@/lib/platform-api';
import { storePlatformSession } from '@/lib/platform-session';
import { BrandLogo } from '@/components/brand/BrandLogo';
import '@/styles/developer.css';

export function DeveloperLogin() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState<CodeChallenge | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      if (!challenge) {
        const result = await platformApi.login({ email, password });
        if ('accessToken' in result) {
          if (result.user.role !== 'platform_developer') throw new Error('This account does not have developer access.');
          storePlatformSession(result.accessToken, result.user); router.replace('/developer');
        } else setChallenge(result);
        setPassword('');
      }
      else {
        const result = await platformApi.verifyCode(challenge.challenge, code);
        if (result.user.role !== 'platform_developer') throw new Error('This account does not have developer access.');
        storePlatformSession(result.accessToken, result.user); router.replace('/developer');
      }
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not sign in'); }
    finally { setBusy(false); }
  }
  return <main className="dv-login" data-no-translate="true">
    <div className="dv-login-card">
      <Link href="/" className="dv-logo"><span><BrandLogo height={42} /></span><div>Svinamkopa<small>Developer console</small></div></Link>
      <h1>{challenge ? 'Verify your sign-in' : 'Developer sign in'}</h1>
      <p>{challenge ? `Enter the 6-digit code sent to ${email}.` : 'Sign in with your developer account.'}</p>
      <form onSubmit={submit}>
        {error && <p className="dv-error" role="alert">{error}</p>}
        {challenge ? <label>Verification code<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} /></label> : <>
          <label>Email<input name="email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
        </>}
        <button className="dv-button dv-primary" disabled={busy}>{busy ? 'Signing in...' : challenge ? 'Verify and open console' : 'Continue'}<ArrowRight size={16} /></button>
        {challenge && <button type="button" className="dv-button" disabled={busy} onClick={() => { setChallenge(null); setCode(''); setError(''); }}><ArrowLeft size={16} />Back to sign in</button>}
      </form>
      <Link className="dv-muted dv-login-help" href="/forgot-password">Forgot password?</Link>
    </div>
  </main>;
}
