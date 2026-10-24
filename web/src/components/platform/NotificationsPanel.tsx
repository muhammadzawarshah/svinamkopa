'use client';

import { Send } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/platform/ConfirmDialog';
import { platformApi, type NotificationAudience, type NotificationBatch } from '@/lib/platform-api';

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
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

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
    setError('');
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
      await load();
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'Could not send the notification');
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <>
      {!pushConfigured && (
        <p className="pf-hint" style={{ marginTop: 0 }}>
          Push notifications are not configured yet, so announcements reach the in-app inbox only.
          Add <code>FIREBASE_SERVICE_ACCOUNT</code> to the API to send them to phones too.
        </p>
      )}

      <section className="pf-card">
        <h2 className="pf-card-title">New announcement</h2>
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
          <input id="notify-title" className="pf-input" maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="New feature: live photo slideshow" />
        </div>
        <div className="pf-field">
          <label className="pf-label" htmlFor="notify-body">Message</label>
          <textarea id="notify-body" className="pf-input" rows={4} maxLength={500} value={body} onChange={(event) => setBody(event.target.value)} placeholder="What do you want to tell them?" />
          <small className="pf-hint">{body.length}/500</small>
        </div>
        {error && <p className="pf-error" role="alert">{error}</p>}
        {message && <p role="status" style={{ color: 'var(--pf-good)' }}>{message}</p>}
        <button type="button" className="pf-btn pf-btn-primary" disabled={!ready || busy} onClick={() => setConfirming(true)}>
          <Send size={16} /> Send notification
        </button>
      </section>

      <h2 className="pf-section-title">Sent</h2>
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
                  <td>{new Date(batch.createdAt).toLocaleString()}</td>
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

      {confirming && (
        <ConfirmDialog
          title="Send this notification?"
          body={`“${title.trim()}” will go to ${audience === 'email' ? email.trim() : audienceLabel(audience).toLowerCase()}. It cannot be unsent.`}
          confirmLabel="Send now"
          busy={busy}
          onConfirm={() => void send()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </>
  );
}
