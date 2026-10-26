'use client';
import Link from 'next/link';
import { Bell, Check, CheckCheck, CircleCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { platformApi, type InboxNotification } from '@/lib/platform-api';
import { PlatformShell } from './PlatformShell';
import '@/styles/organizer-notifications.css';
export const NOTIFICATIONS_CHANGED = 'organizer-notifications-changed';
export function OrganizerNotifications() {
  const [items, setItems] = useState<InboxNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController(); let fetching = false;
    const refresh = async () => {
      if (fetching || document.visibilityState === 'hidden') return;
      fetching = true;
      try { const result = await platformApi.notifications(controller.signal); if (!controller.signal.aborted) { setItems(result.items); setError(''); } }
      catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Could not load notifications'); }
      finally { fetching = false; if (!controller.signal.aborted) setLoading(false); }
    };
    void refresh(); const timer = window.setInterval(refresh, 5000); document.addEventListener('visibilitychange', refresh);
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  async function mark(id?: string) {
    if (busy) return; setBusy(true); setError('');
    try {
      if (id) await platformApi.readNotification(id); else await platformApi.readAllNotifications();
      const at = new Date().toISOString();
      setItems(previous => previous.map(item => !id || item.id === id ? { ...item, readAt: item.readAt ?? at } : item));
      window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not update notification'); }
    finally { setBusy(false); }
  }
  const unread = items.filter(item => !item.readAt).length;
  return <PlatformShell><div className="ow-wrap on-page"><header className="on-heading"><div><span className="pf-eyebrow">YOUR WORKSPACE</span><h1 className="pf-title">Notifications</h1><p>Task completions and updates from your weddings.</p></div><button className="pf-btn" disabled={busy || !unread} onClick={() => void mark()}><CheckCheck size={16}/>Mark all as read</button></header>
    {error && <p className="pf-error" role="alert">{error}</p>}
    {loading ? <p role="status">Loading notifications...</p> : !items.length ? <div className="on-empty"><Bell size={30}/><h2>You are all caught up</h2><p>When a member completes a task, you will see the update here.</p></div> : <ul className="on-list">{items.map(item => <li key={item.id} className={item.readAt ? '' : 'is-unread'}><span className="on-icon">{item.type === 'task_completed' ? <CircleCheck size={22}/> : <Bell size={22}/>}</span><div><h2>{item.title}{!item.readAt && <span className="on-new">New</span>}</h2><p>{item.body}</p><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time><div className="on-links">{item.tenantId && <Link href={`/organizer/weddings/${encodeURIComponent(item.tenantId)}`}>View wedding</Link>}{item.type === 'task_completed' && <Link href="/organizer/messages">Open messages</Link>}</div></div>{!item.readAt && <button className="pf-btn" disabled={busy} onClick={() => void mark(item.id)} aria-label={`Mark as read: ${item.body}`}><Check size={15}/>Read</button>}</li>)}</ul>}
  </div></PlatformShell>;
}
