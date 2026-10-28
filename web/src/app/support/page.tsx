'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Building2, Headset, MessageCircle, Sparkles, Users } from 'lucide-react';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { ChatWorkspace } from '@/components/platform/TeamChatApp';
import { platformApi, type TeamChatContact } from '@/lib/platform-api';
import {
  PLATFORM_SESSION_EVENT,
  readPlatformToken,
  readPlatformUser,
  type PlatformUser,
} from '@/lib/platform-session';

export default function SupportDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<PlatformUser | null>(null);
  const [contacts, setContacts] = useState<TeamChatContact[]>([]);

  useEffect(() => {
    const sync = () => {
      const current = readPlatformUser();
      if (!readPlatformToken() || !current) {
        setUser(null);
        router.replace('/login?next=%2Fsupport');
        return;
      }
      if (current.role !== 'platform_support' && current.role !== 'platform_super_admin') {
        setUser(null);
        router.replace('/dashboard');
        return;
      }
      setUser(current);
    };
    sync();
    window.addEventListener(PLATFORM_SESSION_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PLATFORM_SESSION_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [router]);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    platformApi
      .chatContacts(controller.signal)
      .then(list => {
        if (!controller.signal.aborted) setContacts(list);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [user]);

  if (!user) {
    return (
      <PlatformShell>
        <p className="pf-empty">Loading support workspace…</p>
      </PlatformShell>
    );
  }

  const totalUnread = contacts.reduce((sum, item) => sum + item.unreadCount, 0);
  const activeThreads = contacts.filter(item => !!item.lastMessage).length;

  return (
    <PlatformShell>
      <div className="pf-page" style={{ maxWidth: 1200, margin: '0 auto', padding: '24px 20px 40px' }}>
        <div
          className="pf-card"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            marginBottom: 20,
            background: 'linear-gradient(135deg, #f4f7ee 0%, #ffffff 100%)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <span
              style={{
                width: 48,
                height: 48,
                borderRadius: 14,
                background: '#e3eef2',
                color: '#2b5464',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <Headset size={24} />
            </span>
            <div>
              <p className="pf-eyebrow" style={{ margin: 0 }}>Support Desk</p>
              <h1 style={{ margin: '2px 0 4px', fontSize: 24 }}>Organiser Support Dashboard</h1>
              <p className="pf-muted" style={{ margin: 0, fontSize: 13 }}>
                Every main wedding organiser has your Support Team channel pinned by default in their chat.
              </p>
            </div>
          </div>
          <Link href="/support/messages" className="pf-btn pf-btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <MessageCircle size={16} />
            <span>Full-screen messages</span>
            {totalUnread > 0 && (
              <span className="studio-nav-badge studio-nav-badge-topbar">{totalUnread > 99 ? '99+' : totalUnread}</span>
            )}
          </Link>
        </div>

        <div className="pf-grid pf-grid-3" style={{ marginBottom: 22 }}>
          <div className="pf-stat">
            <div className="pf-stat-value" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Users size={20} /> {contacts.length}
            </div>
            <div className="pf-stat-label">Registered Organisers</div>
          </div>
          <div className="pf-stat pf-stat-trial">
            <div className="pf-stat-value" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <MessageCircle size={20} /> {totalUnread}
            </div>
            <div className="pf-stat-label">Unread Organiser Messages</div>
          </div>
          <div className="pf-stat pf-stat-paying">
            <div className="pf-stat-value" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={20} /> {activeThreads}
            </div>
            <div className="pf-stat-label">Active Conversations</div>
          </div>
        </div>

        {contacts.length > 0 && (
          <div className="pf-card" style={{ marginBottom: 22 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>Wedding Organisers Directory</h2>
              <span className="pf-muted" style={{ fontSize: 12 }}>{contacts.length} active businesses</span>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                gap: 12,
              }}
            >
              {contacts.map(organizer => (
                <div
                  key={organizer.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '12px 14px',
                    border: '1px solid var(--pf-line)',
                    borderRadius: 12,
                    background: '#fafbf7',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ display: 'block', fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {organizer.fullName}
                    </strong>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--pf-muted)' }}>
                      <Building2 size={12} /> {organizer.organizationName || 'Wedding Organizer'}
                    </span>
                    <span style={{ display: 'block', fontSize: 11, color: 'var(--pf-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {organizer.email}
                    </span>
                  </div>
                  <Link
                    href={`/support/messages?member=${encodeURIComponent(organizer.id)}`}
                    className="pf-btn pf-btn-sm"
                    style={{ flexShrink: 0 }}
                  >
                    Chat {organizer.unreadCount > 0 ? `(${organizer.unreadCount})` : ''}
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}

        <ChatWorkspace user={user} embedded />
      </div>
    </PlatformShell>
  );
}
