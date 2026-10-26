'use client';

import { useState } from 'react';
import { platformApi } from '@/lib/platform-api';
import { storePlatformSession } from '@/lib/platform-session';

export function AccountPasswordForm({ heading = 'Account settings' }: { heading?: string }) {
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNext] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage('');
    setError('');
    setBusy(true);
    try {
      const result = await platformApi.changePassword({ currentPassword, newPassword });
      storePlatformSession(result.accessToken, result.user);
      setMessage('Password changed. Other devices have been signed out.');
      setCurrent('');
      setNext('');
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : 'Could not change your password');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h2 className="pf-section-title" id="account">{heading}</h2>
      <form className="pf-card pf-form" onSubmit={submit} style={{ maxWidth: 460 }}>
        <h3 className="pf-card-title">Change password</h3>
        <p className="pf-card-sub">
          This is also the password you use on your own wedding dashboard.
        </p>
        <div className="pf-field">
          <label className="pf-label" htmlFor="currentPassword">Current password</label>
          <input id="currentPassword" type="password" className="pf-input" value={currentPassword} onChange={(e) => setCurrent(e.target.value)} required autoComplete="current-password" />
        </div>
        <div className="pf-field">
          <label className="pf-label" htmlFor="newPassword">New password</label>
          <input id="newPassword" type="password" className="pf-input" value={newPassword} onChange={(e) => setNext(e.target.value)} required minLength={8} autoComplete="new-password" />
        </div>
        {error && <p className="pf-error">{error}</p>}
        {message && <p className="pf-ok">{message}</p>}
        <button className="pf-btn" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
      </form>
    </>
  );
}
