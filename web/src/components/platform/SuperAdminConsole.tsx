'use client';

import { EmailPanel } from './EmailPanel';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  BadgeDollarSign,
  CreditCard,
  LayoutDashboard,
  Megaphone,
  MessageCircle,
  FileText,
  Image as ImageIcon,
  Languages,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { PlatformShell } from './PlatformShell';
import { ADMIN_NAV_PARENT } from './AdminSectionNavigation';
import { RailNav } from './RailNav';
import { AdminOverviewPanel } from './AdminOverviewPanel';
import { SalesDashboardPanel } from './SalesDashboardPanel';
import { MarketingDashboardPanel } from './MarketingDashboardPanel';
import { FinanceDashboardPanel } from './FinanceDashboardPanel';
import { AccountsPanel } from './AccountsPanel';
import { OrganizersPanel } from './OrganizersPanel';
import { SiteImagesPanel } from './SiteImagesPanel';
import { LoginsPanel } from './LoginsPanel';
import { PackagesPanel } from './PackagesPanel';
import { PaymentsPanel } from './PaymentsPanel';
import { NotificationsPanel } from './NotificationsPanel';
import { TranslationsPanel } from './TranslationsPanel';
import { LandingCopyPanel } from './LandingCopyPanel';
import { ChatWorkspace } from './TeamChatApp';
import { platformApi, TEAM_CHAT_UNREAD_CHANGED } from '@/lib/platform-api';
import { readPlatformUser, type PlatformUser } from '@/lib/platform-session';
import { ADMIN_SECTIONS, adminSectionHref, isAdminSection, type AdminSection } from '@/lib/superadmin-sections';

const ICONS: Partial<Record<AdminSection, LucideIcon>> = {
  overview: LayoutDashboard, sales: BadgeDollarSign, marketing: Megaphone, finance: CreditCard,
  accounts: Users, messages: MessageCircle, logins: ShieldCheck, translations: Languages, landing: FileText, images: ImageIcon,
};
type NavLink = { section: AdminSection; label: string; children?: { section: AdminSection; label: string }[] };
const NAV_GROUPS: { label: string; links: NavLink[] }[] = [
  { label: 'Dashboard', links: [{ section: 'overview', label: 'Overview' }] },
  {
    label: 'Business',
    links: [
      { section: 'sales', label: 'Sales', children: [{ section: 'sales', label: 'Summary' }, { section: 'packages', label: 'Packages & rates' }] },
      {
        section: 'marketing',
        label: 'Marketing',
        children: [
          { section: 'marketing', label: 'Summary' },
          { section: 'notifications', label: 'Announcements' },
          { section: 'images', label: 'Website images' },
          { section: 'landing', label: 'Home page text' },
        ],
      },
      { section: 'finance', label: 'Finance', children: [{ section: 'finance', label: 'Summary' }, { section: 'payments', label: 'Transactions' }] },
    ],
  },
  {
    label: 'Workspace',
    links: [
      { section: 'accounts', label: 'Customers', children: [{ section: 'accounts', label: 'Accounts' }, { section: 'organizers', label: 'Organisers' }] },
      { section: 'messages', label: 'Messages' },
      { section: 'email', label: 'Email' },
    ],
  },
  { label: 'Content', links: [{ section: 'translations', label: 'Translations' }] },
  { label: 'Security', links: [{ section: 'logins', label: 'Sign-in activity' }] },
];

/**
 * The platform owner's console. Every section is its own route, rendered
 * through this component, so a refresh stays on the section that was open.
 * A section only fetches its data when it is shown.
 */
export function SuperAdminConsole({ section }: { section: AdminSection }) {
  const router = useRouter();
  const pathname = usePathname();
  const [currentUser, setCurrentUser] = useState<PlatformUser | null>(null);
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  useEffect(() => {
    const user = readPlatformUser();
    if (!user) router.replace(`/login?next=${encodeURIComponent(pathname || '/superadmin')}`);
    else if (user.role !== 'platform_super_admin') router.replace('/dashboard');
    // eslint-disable-next-line react-hooks/set-state-in-effect
    else setCurrentUser(user);
  }, [router, pathname]);

  useEffect(() => {
    if (!currentUser || currentUser.role !== 'platform_super_admin') return;
    const controller = new AbortController();
    let fetching = false;
    const syncUnread = async () => {
      if (fetching || controller.signal.aborted || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) return;
      fetching = true;
      try {
        const data = await platformApi.chatUnreadCount(controller.signal);
        if (!controller.signal.aborted) {
          setUnreadChatCount(data.totalUnread || 0);
        }
      } catch {
        /* Retry on next poll */
      } finally {
        fetching = false;
      }
    };
    void syncUnread();
    const timer = window.setInterval(syncUnread, 5000);
    window.addEventListener(TEAM_CHAT_UNREAD_CHANGED, syncUnread);
    window.addEventListener('focus', syncUnread);
    document.addEventListener('visibilitychange', syncUnread);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener(TEAM_CHAT_UNREAD_CHANGED, syncUnread);
      window.removeEventListener('focus', syncUnread);
      document.removeEventListener('visibilitychange', syncUnread);
    };
  }, [currentUser]);

  if (!currentUser) {
    return (
      <PlatformShell>
        <p className="pf-empty">Checking your access…</p>
      </PlatformShell>
    );
  }

  // Rendered inside the shell's left rail, the same one the support desk uses.
  const railNav = (closeMenu: () => void) => (
    <RailNav
      closeMenu={closeMenu}
      groups={NAV_GROUPS.map(group => ({
        label: group.label,
        items: group.links.map(({ section: key, label, children }) => ({
          key,
          href: adminSectionHref(key),
          label,
          icon: ICONS[key] ?? LayoutDashboard,
          current: ADMIN_NAV_PARENT[section] === key,
          children: children?.map(child => ({ href: adminSectionHref(child.section), label: child.label, current: section === child.section })),
          badge: key === 'messages' && unreadChatCount > 0 ? (
            <span className="studio-nav-badge" aria-label={`${unreadChatCount} unread messages`}>
              {unreadChatCount > 99 ? '99+' : unreadChatCount}
            </span>
          ) : undefined,
        })),
      }))}
    />
  );

  // The chat fills the whole area beside the rail, with no section header.
  if (section === 'messages') {
    return (
      <PlatformShell railNav={railNav}>
        <div className="pf-admin pf-admin-chat">
          <ChatWorkspace user={currentUser} embedded />
        </div>
      </PlatformShell>
    );
  }

  const meta = ADMIN_SECTIONS[section];

  return (
    <PlatformShell railNav={railNav}>
      <div className="pf-admin">
        <div className="pf-admin-main">

          {/* Per-section header — eyebrow + Fraunces title + description */}
          <header className="pf-admin-section-head">
            <div className="pf-admin-section-copy">
              <p className="pf-admin-section-eyebrow">{meta.eyebrow}</p>
              <h1 className="pf-admin-section-title">{meta.title}</h1>
              {meta.desc && <p className="pf-admin-section-desc">{meta.desc}</p>}
            </div>
            <div className="pf-admin-section-actions">
              {section === 'accounts'   && <ExportButton kind="accounts" />}
              {section === 'organizers' && <ExportButton kind="organizations" />}
              {section === 'payments'   && <ExportButton kind="payments" />}
              {section === 'logins'     && <ExportButton kind="logins" />}
            </div>
          </header>

          {/* Section content */}
          <div className="pf-admin-content">
            {section === 'email' && <EmailPanel />}
            {section === 'overview'      && <AdminOverviewPanel />}
            {section === 'sales' && <SalesDashboardPanel />}
            {section === 'marketing' && <MarketingDashboardPanel />}
            {section === 'finance' && <FinanceDashboardPanel />}
            {section === 'accounts'      && <AccountsPanel />}
            {section === 'organizers'    && <OrganizersPanel />}
            {section === 'payments'      && <PaymentsPanel onNavigate={(target) => { if (isAdminSection(target)) router.push(adminSectionHref(target)); }} />}
            {section === 'logins'        && <LoginsPanel />}
            {section === 'notifications' && <NotificationsPanel />}
            {section === 'packages'      && <PackagesPanel />}
            {section === 'images'        && <SiteImagesPanel />}
            {section === 'translations'  && <TranslationsPanel />}
            {section === 'landing'       && <LandingCopyPanel />}
          </div>
        </div>
      </div>
    </PlatformShell>
  );
}

// ---- Export button --------------------------------------------------------

function ExportButton({ kind }: { kind: 'accounts' | 'organizations' | 'payments' | 'logins' }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run() {
    setBusy(true);
    setError('');
    try {
      await platformApi.adminExportCsv(kind);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="pf-btn pf-btn-sm" onClick={run} disabled={busy}>
        {busy ? 'Preparing…' : 'Export CSV'}
      </button>
      {error && <span className="pf-error" style={{ fontSize: 12 }}>{error}</span>}
    </>
  );
}
