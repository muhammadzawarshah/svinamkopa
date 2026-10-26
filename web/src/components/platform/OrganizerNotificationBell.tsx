'use client';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { useEffect, useState } from 'react';
import { platformApi } from '@/lib/platform-api';
import '@/styles/organizer-notifications.css';
const NOTIFICATIONS_CHANGED = 'organizer-notifications-changed';
export function OrganizerNotificationBell() {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let fetching = false;
    const refresh = async () => {
      if (fetching || document.visibilityState === 'hidden') return;
      fetching = true;
      try { const inbox = await platformApi.notifications(controller.signal); if (!controller.signal.aborted) setUnread(inbox.unread); } catch { /* Retry on the next refresh. */ }
      finally { fetching = false; }
    };
    void refresh(); const timer = window.setInterval(refresh, 5000);
    window.addEventListener(NOTIFICATIONS_CHANGED, refresh); document.addEventListener('visibilitychange', refresh);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener(NOTIFICATIONS_CHANGED, refresh); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  return <Link href="/organizer/notifications" className="studio-icon-button on-bell" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}><Bell size={20}/>{unread > 0 && <span>{unread > 99 ? '99+' : unread}</span>}</Link>;
}
