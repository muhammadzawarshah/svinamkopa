'use client';

import { CheckCircle2, KeyRound, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { platformApi } from '@/lib/platform-api';
import { storePlatformSession } from '@/lib/platform-session';

/**
 * `wide` shows a single "Password" row on the dashboard, with the form itself
 * in a modal; without it the form sits inline, as on the organiser profile.
 */
export function AccountPasswordForm({ heading = 'Account settings', wide = false }: { heading?: string; wide?: boolean }) {
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNext] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  function openModal() {
    setCurrent('');
    setNext('');
    setError('');
    setMessage('');
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busy) setOpen(false);
    }
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, busy]);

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
      setOpen(false);
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : 'Could not change your password');
    } finally {
      setBusy(false);
    }
  }

  if (wide) {
    return (
      <>
        <section className="pf-card studio-security-card" id="account" aria-label={heading}>
          <span className="studio-security-icon"><KeyRound size={18} /></span>
          <div className="studio-security-copy">
            <h3 className="pf-card-title">Password</h3>
            <p className="pf-card-sub">Change the password you use to sign in to your wedding dashboard.</p>
            {message && <p className="studio-security-ok" role="status"><CheckCircle2 size={14} />{message}</p>}
          </div>
          <button type="button" className="pf-btn pf-btn-primary studio-security-open" onClick={openModal}>
            Change password
          </button>
        </section>

        {open && (
          <div
            className="studio-modal-backdrop"
            onMouseDown={event => { if (event.target === event.currentTarget && !busy) setOpen(false); }}
          >
            <form className="pf-card pf-form studio-modal" role="dialog" aria-modal="true" aria-labelledby="changePasswordTitle" onSubmit={submit}>
              <div className="studio-modal-head">
                <div>
                  <h3 className="pf-card-title" id="changePasswordTitle">Change password</h3>
                  <p className="pf-card-sub">Other devices are signed out once it is changed.</p>
                </div>
                <button type="button" className="studio-modal-close" onClick={() => setOpen(false)} disabled={busy} aria-label="Close">
                  <X size={18} />
                </button>
              </div>
              <div className="pf-field">
                <label className="pf-label" htmlFor="currentPassword">Current password</label>
                <input id="currentPassword" type="password" className="pf-input" value={currentPassword} onChange={(e) => setCurrent(e.target.value)} required autoComplete="current-password" autoFocus />
              </div>
              <div className="pf-field">
                <label className="pf-label" htmlFor="newPassword">New password</label>
                <input id="newPassword" type="password" className="pf-input" value={newPassword} onChange={(e) => setNext(e.target.value)} required minLength={8} autoComplete="new-password" />
                <small className="studio-security-hint">At least 8 characters</small>
              </div>
              {error && <p className="pf-error" role="alert">{error}</p>}
              <div className="studio-modal-actions">
                <button type="button" className="pf-btn" onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
                <button className="pf-btn pf-btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
              </div>
            </form>
          </div>
        )}
      </>
    );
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
