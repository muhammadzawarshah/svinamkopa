'use client';
import { useEffect, useRef, useState } from 'react';
import { formatDate } from '@/lib/format-date';
import { createPortal } from 'react-dom';
import { platformApi, type PartnerSummary } from '@/lib/platform-api';
import styles from './OrganizerCreditControl.module.css';

const labels: Record<string, string> = { initial: 'Welcome credits', wedding: 'Wedding created', referral: 'Couple package reward', refund: 'Reward reversed', purchase: 'Credit package purchased', purchase_refund: 'Credit package refunded', admin_adjustment: 'Admin adjustment' };
export function OrganizerCreditControl({ organizer, onClose }: { organizer: { id: string; name: string }; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<PartnerSummary | null>(null);
  const [direction, setDirection] = useState('add');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const attempt = useRef<{ amount: number; expectedBalance: number; requestId: string; note: string } | null>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    let active = true;
    platformApi.adminOrganizerCredits(organizer.id).then(result => { if (active) setData(result); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Could not load credits.'); });
    return () => { active = false; element?.close(); };
  }, [organizer.id]);
  function edit() { attempt.current = null; setNotice(''); }
  async function reload() {
    setBusy(true); setError('');
    try { setData(await platformApi.adminOrganizerCredits(organizer.id)); attempt.current = null; }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not reload credits.'); }
    finally { setBusy(false); }
  }
  const number = Number(amount);
  const delta = direction === 'add' ? number : -number;
  const valid = !!data && amount !== '' && Number.isInteger(number) && number > 0 && number <= 1000000 && note.trim().length > 0 && (direction === 'add' || data.balance >= number);
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!valid || !data || busy) return;
    setBusy(true); setError(''); setNotice('');
    // Reuse the same reference after a network failure, so retrying cannot double-apply a movement.
    const input = attempt.current ?? { amount: delta, expectedBalance: data.balance, requestId: crypto.randomUUID(), note: note.trim() };
    attempt.current = input;
    try {
      const result = await platformApi.adminAdjustOrganizerCredits(organizer.id, input);
      setData(result); setAmount(''); setNote(''); attempt.current = null;
      setNotice('Credits updated.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update credits.'); }
    finally { setBusy(false); }
  }
  return createPortal(<dialog ref={dialog} className={`pf ${styles.dialog}`} aria-labelledby="credit-control-title" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <header className={styles.header}><div><h2 id="credit-control-title">Manage credits</h2><p>{organizer.name}</p></div><button type="button" className={styles.close} aria-label="Close credit controls" disabled={busy} onClick={onClose}>Close</button></header>
    {data ? <div className={styles.balance}><span>Available credits</span><strong>{data.balance}</strong><small>1 credit = 1 wedding</small></div> : <p role="status">Loading balance...</p>}
    {error && <div className={styles.error} role="alert"><p>{error}</p><button type="button" onClick={reload} disabled={busy}>Reload balance</button></div>}
    {notice && <p role="status" className={styles.success}>{notice}</p>}
    <form onSubmit={save} className={styles.form}>
      <label>Action<select value={direction} disabled={busy || !data} onChange={event => { setDirection(event.target.value); edit(); }}><option value="add">Add credits</option><option value="remove">Remove credits</option></select></label>
      <label>Credits<input type="number" min={1} max={direction === 'remove' ? Math.max(0, data?.balance ?? 0) : 1000000} step={1} required value={amount} disabled={busy || !data} onChange={event => { setAmount(event.target.value); edit(); }}/></label>
      <label className={styles.full}>Reason<input type="text" maxLength={240} required placeholder="Reason for this adjustment" value={note} disabled={busy || !data} onChange={event => { setNote(event.target.value); edit(); }}/></label>
      {data && amount && <p className={styles.preview} aria-live="polite">{valid ? `New balance: ${data.balance + delta} credits` : direction === 'remove' && number > data.balance ? 'Not enough credits to remove this amount.' : 'Enter whole credits and a reason.'}</p>}
      <button className={styles.submit} disabled={busy || !valid} type="submit">{busy ? 'Saving...' : direction === 'add' ? 'Add credits' : 'Remove credits'}</button>
    </form>
    {data && <details className={styles.history}><summary>Credit history</summary><div><table><thead><tr><th>Date</th><th>Activity</th><th>Credits</th></tr></thead><tbody>{data.history.map(entry => <tr key={entry.id}><td>{formatDate(entry.createdAt)}</td><td>{labels[entry.reason] ?? entry.reason}{entry.note && <small>{entry.note}</small>}</td><td>{entry.amount > 0 ? '+' : ''}{entry.amount}</td></tr>)}</tbody></table></div></details>}
  </dialog>, document.body);
}
