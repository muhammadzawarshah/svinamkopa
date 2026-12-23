'use client';

import { Plus, Send, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { platformApi, type NotificationAudience, type NotificationBatch } from '@/lib/platform-api';
import { formatDateTime } from '@/lib/format-date';

const AUDIENCES: Array<{ key: NotificationAudience; label: string }> = [
  { key: 'all', label: 'Everyone' },
  { key: 'couples', label: 'Couples only' },
  { key: 'organizers', label: 'Wedding organisers only' },
  { key: 'email', label: 'One account (by email)' },
];

function audienceLabel(audience: string) {
  if (audience.startsWith('email:')) return audience.slice(6);
  return AUDIENCES.find((option) => option.key === audience)?.label ?? audience;
}

/**
 * The super-admin's announcement composer. Every recipient gets it in their
 * in-app inbox; phones with push enabled also get it on the lock screen.
 */
export function NotificationsPanel() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<NotificationAudience>('all');
  const [email, setEmail] = useState('');
  const [batches, setBatches] = useState<NotificationBatch[]>([]);
  const [pushConfigured, setPushConfigured] = useState(true);
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [message, setMessage] = useState('');

  function openComposer() {
    setFormError('');
    setMessage('');
    setConfirming(false);
    setOpen(true);
  }

  function closeComposer() {
    if (busy) return;
    setOpen(false);
    setConfirming(false);
  }

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busy) {
        setOpen(false);
        setConfirming(false);
      }
    }
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, busy]);

  const load = useCallback(
    () =>
      platformApi
        .notificationBatches()
        .then((data) => {
          setBatches(data.batches);
          setPushConfigured(data.pushConfigured);
        })
        .catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : 'Could not load history')),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const ready = title.trim().length >= 2 && body.trim().length >= 2 && (audience !== 'email' || email.includes('@'));

  async function send() {
    setBusy(true);
    setFormError('');
    setMessage('');
    try {
      const result = await platformApi.sendNotification({
        title: title.trim(),
        body: body.trim(),
        audience,
        target: audience === 'email' ? email.trim() : undefined,
      });
      setMessage(`Sent to ${result.recipients} ${result.recipients === 1 ? 'person' : 'people'}.`);
      setTitle('');
      setBody('');
      setOpen(false);
      await load();
    } catch (sendError) {
      setFormError(sendError instanceof Error ? sendError.message : 'Could not send the notification');
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  const recipientText = audience === 'email' ? email.trim() : audienceLabel(audience).toLowerCase();

  return (
    <>
      {!pushConfigured && (
        <p className="pf-hint" style={{ marginTop: 0 }}>
          Push notifications are not configured yet, so announcements reach the in-app inbox only.
          Add <code>FIREBASE_SERVICE_ACCOUNT</code> to the API to send them to phones too.
        </p>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <h2 className="pf-section-title" style={{ margin: 0 }}>Sent</h2>
        <button type="button" className="pf-btn pf-btn-primary" onClick={openComposer}>
          <Plus size={16} /> New announcement
        </button>
      </div>
      {error && <p className="pf-error" role="alert">{error}</p>}
      {message && <p role="status" style={{ color: 'var(--pf-good)' }}>{message}</p>}

      {batches.length === 0 ? (
        <div className="pf-card"><p className="pf-empty" style={{ padding: 0 }}>Nothing sent yet.</p></div>
      ) : (
        <div className="pf-table-wrap">
          <table className="pf-table">
            <thead>
              <tr><th>Date</th><th>Title</th><th>Sent to</th><th>Recipients</th><th>Opened</th></tr>
            </thead>
            <tbody>
              {batches.map((batch) => (
                <tr key={batch.id}>
                  <td>{formatDateTime(batch.createdAt)}</td>
                  <td><strong>{batch.title}</strong><br /><small className="pf-muted">{batch.body}</small></td>
                  <td>{audienceLabel(batch.audience)}</td>
                  <td>{batch.recipientCount}</td>
                  <td>{batch.readCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {open && (
        <div
          className="studio-modal-backdrop"
          onMouseDown={(event) => { if (event.target === event.currentTarget) closeComposer(); }}
        >
          <form
            className="pf-card pf-form studio-modal"
            style={{ maxWidth: 520 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="notify-modal-title"
            onSubmit={(event) => {
              event.preventDefault();
              if (confirming) void send();
              else if (ready) setConfirming(true);
            }}
          >
            <div className="studio-modal-head">
              <div>
                <h3 className="pf-card-title" id="notify-modal-title">{confirming ? 'Send this notification?' : 'New announcement'}</h3>
                <p className="pf-card-sub">
                  {confirming
                    ? 'It cannot be unsent.'
                    : 'Goes to the in-app inbox, and to phones with push turned on.'}
                </p>
              </div>
              <button type="button" className="studio-modal-close" onClick={closeComposer} disabled={busy} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            {confirming ? (
              <p className="pf-muted" style={{ margin: 0, lineHeight: 1.6 }}>
                <strong>“{title.trim()}”</strong> will go to <strong>{recipientText}</strong>.
              </p>
            ) : (
              <>
                <div className="pf-field">
                  <label className="pf-label" htmlFor="notify-audience">Send to</label>
                  <select id="notify-audience" className="pf-input" value={audience} onChange={(event) => setAudience(event.target.value as NotificationAudience)}>
                    {AUDIENCES.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
                  </select>
                </div>
                {audience === 'email' && (
                  <div className="pf-field">
                    <label className="pf-label" htmlFor="notify-email">Account email</label>
                    <input id="notify-email" className="pf-input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="couple@example.com" />
                  </div>
                )}
                <div className="pf-field">
                  <label className="pf-label" htmlFor="notify-title">Title</label>
                  <input id="notify-title" className="pf-input" maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="New feature: live photo slideshow" autoFocus />
                </div>
                <div className="pf-field">
                  <label className="pf-label" htmlFor="notify-body">Message</label>
                  <textarea id="notify-body" className="pf-input" rows={4} maxLength={500} value={body} onChange={(event) => setBody(event.target.value)} placeholder="What do you want to tell them?" />
                  <small className="pf-hint">{body.length}/500</small>
                </div>
              </>
            )}

            {formError && <p className="pf-error" role="alert">{formError}</p>}

            <div className="studio-modal-actions">
              {confirming ? (
                <button type="button" className="pf-btn" onClick={() => setConfirming(false)} disabled={busy}>Back</button>
              ) : (
                <button type="button" className="pf-btn" onClick={closeComposer}>Cancel</button>
              )}
              <button type="submit" className="pf-btn pf-btn-primary" disabled={busy || !ready}>
                <Send size={16} /> {confirming ? (busy ? 'Sending…' : 'Send now') : 'Send notification'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
