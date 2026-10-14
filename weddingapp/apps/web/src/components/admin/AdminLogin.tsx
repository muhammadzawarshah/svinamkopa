'use client';

import Link from 'next/link';
import { FormEvent } from 'react';
import { ChevronLeft, LogIn, ShieldCheck } from 'lucide-react';

/** Code-entry screen shown until an organizer/couple token is obtained. */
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
        <p>Use the organizer or couple&apos;s four-digit code.</p>
        <input name="code" inputMode="numeric" maxLength={4} placeholder="0000" required />
        <button className="primary-button" disabled={loading}>
          <LogIn size={17} />{loading ? 'Checking...' : 'Open dashboard'}
        </button>
        {message && <div className="access-error">{message}</div>}
        <Link href="/"><ChevronLeft size={16} />Back to invitation</Link>
      </form>
    </main>
  );
}
