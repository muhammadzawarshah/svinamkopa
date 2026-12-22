'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, Building2, CheckCheck, Heart, Mail, Megaphone } from 'lucide-react';
import { platformApi, type InboxNotification } from '@/lib/platform-api';
import { adminSectionHref } from '@/lib/superadmin-sections';
import styles from './SuperAdminNotificationBell.module.css';

const POLL_MS = 15_000;

/** Where a notification leads when clicked, if anywhere. */
function targetFor(item: InboxNotification): string | null {
  if (item.type === 'signup_couple') return adminSectionHref('accounts');
  if (item.type === 'signup_organizer') return adminSectionHref('organizers');
  if (item.type === 'mail_received') return adminSectionHref('email');
  return null;
}

function iconFor(type: string) {
  if (type === 'signup_couple') return Heart;
  if (type === 'signup_organizer') return Building2;
  if (type === 'mail_received') return Mail;
  return Megaphone;
}

function timeAgo(iso: string, now: number) {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * The super admin's notification bell: an icon-only button in the top bar
 * with an unread count, opening a panel with the latest notifications
 * (new registrations and anything else sent to the admin's inbox).
 */
export function SuperAdminNotificationBell() {
  const router = useRouter();
  const [items, setItems] = useState<InboxNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(0);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    try {
      const inbox = await platformApi.notifications(signal);
      if (signal?.aborted) return;
      setItems(inbox.items);
      setUnread(inbox.unread);
      setNow(Date.now());
      setLoaded(true);
    } catch {
      /* Retry on the next poll. */
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const tick = () => void refresh(controller.signal);
    tick();
    const timer = window.setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, [refresh]);

  // Close on outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!wrapper.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);

  const toggle = () => {
    setOpen((value) => !value);
    if (!open) void refresh();
  };

  const markRead = async (item: InboxNotification) => {
    if (item.readAt) return;
    const readAt = new Date().toISOString();
    setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, readAt } : row)));
    setUnread((count) => Math.max(0, count - 1));
    await platformApi.readNotification(item.id).catch(() => void refresh());
  };

  const markAllRead = async () => {
    const readAt = new Date().toISOString();
    setItems((prev) => prev.map((row) => (row.readAt ? row : { ...row, readAt })));
    setUnread(0);
    await platformApi.readAllNotifications().catch(() => void refresh());
  };

  const openItem = (item: InboxNotification) => {
    void markRead(item);
    const target = targetFor(item);
    if (target) {
      setOpen(false);
      router.push(target);
    }
  };

  const badge = unread > 99 ? '99+' : String(unread);

  return (
    <div className={styles.wrapper} ref={wrapper}>
      <button
        type="button"
        ref={trigger}
        className={`studio-icon-button ${styles.trigger}`}
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        title="Notifications"
        aria-expanded={open}
        aria-controls="superadmin-notifications"
        onClick={toggle}
      >
        <Bell size={19} aria-hidden="true" />
        {unread > 0 && <span className={styles.badge} aria-hidden="true">{badge}</span>}
      </button>

      {open && (
        <div className={styles.panel} id="superadmin-notifications" role="dialog" aria-label="Notifications">
          <div className={styles.head}>
            <strong>Notifications</strong>
            {unread > 0 && (
              <button type="button" className={styles.markAll} onClick={() => void markAllRead()}>
                <CheckCheck size={15} aria-hidden="true" /> Mark all read
              </button>
            )}
          </div>

          {!loaded ? (
            <p className={styles.empty}>Loading…</p>
          ) : items.length === 0 ? (
            <div className={styles.empty}>
              <Bell size={26} aria-hidden="true" />
              <p>No notifications yet.</p>
              <small>New registrations and email replies will appear here.</small>
            </div>
          ) : (
            <ul className={styles.list}>
              {items.map((item) => {
                const Icon = iconFor(item.type);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={styles.item}
                      data-unread={item.readAt ? undefined : 'true'}
                      onClick={() => openItem(item)}
                    >
                      <span className={styles.icon} aria-hidden="true"><Icon size={16} /></span>
                      <span className={styles.copy}>
                        <strong>{item.title}</strong>
                        <span>{item.body}</span>
                        <time dateTime={item.createdAt}>{timeAgo(item.createdAt, now)}</time>
                      </span>
                      {!item.readAt && <span className={styles.dot} aria-label="Unread" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
