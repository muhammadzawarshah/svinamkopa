'use client';

import { FormEvent } from 'react';
import { SiteHomeLink } from '@/components/SiteHomeLink';
import { ChevronLeft, LogIn, ShieldCheck } from 'lucide-react';

/** Code-entry screen shown until an organiser/couple token is obtained. */
export function AdminLogin({ onLogin, loading, message }: {
  onLogin: (code: string) => void;
  loading: boolean;
  message: string;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get('code')?.toString() ?? '';
    onLogin(code);
  }

  return (
    <main className="admin-login">
      <form onSubmit={submit}>
        <ShieldCheck size={42} />
        <span className="eyebrow">Protected operations</span>
        <h1>Admin access</h1>
        <p>Use the organiser or couple&apos;s password.</p>
        <input name="code" type="password" placeholder="Password" required />
        <button className="primary-button" disabled={loading}>
          <LogIn size={17} />{loading ? 'Checking...' : 'Open dashboard'}
        </button>
        {message && <div className="access-error">{message}</div>}
        <SiteHomeLink><ChevronLeft size={16} />Back to invitation</SiteHomeLink>
      </form>
    </main>
  );
}
