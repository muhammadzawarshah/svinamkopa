'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  BadgeDollarSign,
  Briefcase,
  CreditCard,
  Image as ImageIcon,
  LayoutDashboard,
  MessageCircle,
  ShieldCheck,
  Users,
  AlertTriangle,
  Bell,
  Menu,
  X,
} from 'lucide-react';
import { useDrawer } from '@/lib/use-drawer';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { AccountsPanel } from '@/components/platform/AccountsPanel';
import { OrganizersPanel } from '@/components/platform/OrganizersPanel';
import { SiteImagesPanel } from '@/components/platform/SiteImagesPanel';
import { LoginsPanel } from '@/components/platform/LoginsPanel';
import { WeddingDateAlerts } from '@/components/platform/WeddingDateAlerts';
import { PackagesPanel } from '@/components/platform/PackagesPanel';
import { PaymentsPanel } from '@/components/platform/PaymentsPanel';
import { NotificationsPanel } from '@/components/platform/NotificationsPanel';
import { ChatWorkspace } from '@/components/platform/TeamChatApp';
import { formatMoney } from '@/lib/money';
import { platformApi, TEAM_CHAT_UNREAD_CHANGED, type Account, type PlatformOverview } from '@/lib/platform-api';
import { readPlatformUser, type PlatformUser } from '@/lib/platform-session';

// ---- navigation structure -----------------------------------------------

const MAIN_TABS = [
  { key: 'overview',      label: 'Overview',         icon: LayoutDashboard },
  { key: 'accounts',      label: 'Accounts',          icon: Users },
  { key: 'organizers',    label: 'Organisers',         icon: Briefcase },
  { key: 'messages',      label: 'Organizer Chat',     icon: MessageCircle },
  { key: 'payments',      label: 'Payments',           icon: CreditCard },
  { key: 'logins',        label: 'Sign-in activity',   icon: ShieldCheck },
  { key: 'notifications', label: 'Notifications',      icon: Bell },
] as const;

const CONFIG_TABS = [
  { key: 'packages', label: 'Packages & rates', icon: BadgeDollarSign },
  { key: 'images',   label: 'Website images',   icon: ImageIcon },
] as const;

const ALL_TABS = [...MAIN_TABS, ...CONFIG_TABS] as const;
type TabKey = (typeof ALL_TABS)[number]['key'];

// ---- per-section metadata ------------------------------------------------

const SECTION_META: Record<TabKey, { eyebrow: string; title: string; desc: string }> = {
  overview:   { eyebrow: 'Platform',      title: 'Overview',            desc: 'Live numbers across every account on the platform.' },
  accounts:   { eyebrow: 'Manage',        title: 'Accounts',            desc: 'Customer workspaces — grant packages, suspend or remove.' },
  organizers: { eyebrow: 'Manage',        title: 'Organisers',          desc: 'Wedding-agency accounts and the weddings they run.' },
  messages:   { eyebrow: 'Direct Chat',   title: 'Organiser Messages',  desc: 'Direct conversation with every wedding organiser registered on the platform.' },
  payments:   { eyebrow: 'Manage',        title: 'Payments',            desc: 'Every transaction across the platform, successful or not.' },
  logins:     { eyebrow: 'Manage',        title: 'Sign-in activity',    desc: 'Every authentication attempt — watch for repeated failures.' },
  notifications: { eyebrow: 'Manage',     title: 'Notifications',       desc: 'Send an announcement to customers\' apps and inboxes.' },
  packages:   { eyebrow: 'Configuration', title: 'Packages & rates',    desc: 'Set public prices. Changes go live on save; existing customers keep their agreed rate.' },
  images:     { eyebrow: 'Configuration', title: 'Website images',      desc: 'The photographs shown on /pricing. Replace without a deploy.' },
};

// ---- page ----------------------------------------------------------------

/**
 * The platform owner's console. Every panel is lazy: a tab only fetches when
 * it is opened, so landing here does not pull the whole payments and login
 * history in one go.
 */
export default function SuperAdminPage() {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>('overview');
  const [currentUser, setCurrentUser] = useState<PlatformUser | null>(null);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  // Below 800px the admin tools are a drawer from the left.
  const [navOpen, setNavOpen] = useState(false);
  useDrawer(navOpen, () => setNavOpen(false), '(min-width: 801px)');
  const selectTab = (key: TabKey) => {
    setTab(key);
    setNavOpen(false);
  };

  useEffect(() => {
    const user = readPlatformUser();
    if (!user) router.replace('/login?next=%2Fsuperadmin');
    else if (user.role !== 'platform_super_admin') router.replace('/dashboard');
    // eslint-disable-next-line react-hooks/set-state-in-effect
    else setCurrentUser(user);
  }, [router]);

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

  const meta = SECTION_META[tab];

  return (
    <PlatformShell>
      <div className="pf-admin">

        {/* ---- sidebar -------------------------------------------------- */}
        <div className={`pf-admin-scrim${navOpen ? ' is-open' : ''}`} aria-hidden="true" onClick={() => setNavOpen(false)} />
        <aside className={`pf-admin-sidebar${navOpen ? ' is-open' : ''}`} id="admin-navigation" aria-label="Super admin navigation">
          <div className="pf-admin-sidebar-brand">
            <span className="pf-admin-sidebar-icon">
              <LayoutDashboard size={16} />
            </span>
            <span>Admin tools</span>
            <button type="button" className="pf-admin-drawer-close" aria-label="Close admin navigation" onClick={() => setNavOpen(false)}>
              <X size={18} />
            </button>
          </div>

          {/* Main section group */}
          <div className="pf-admin-nav-group">
            <p className="pf-admin-nav-label">Manage</p>
            <nav className="pf-admin-menu" role="tablist" aria-label="Main sections">
              {MAIN_TABS.map((option) => {
                const Icon = option.icon;
                const isChatTab = option.key === 'messages';
                return (
                  <button
                    key={option.key}
                    type="button"
                    role="tab"
                    aria-selected={tab === option.key}
                    className="pf-admin-menu-item"
                    onClick={() => selectTab(option.key)}
                  >
                    <Icon size={17} strokeWidth={2} />
                    <span>{option.label}</span>
                    {isChatTab && unreadChatCount > 0 && (
                      <span className="studio-nav-badge pf-admin-unread-badge" aria-label={`${unreadChatCount} unread messages`}>
                        {unreadChatCount > 99 ? '99+' : unreadChatCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Configuration group */}
          <div className="pf-admin-nav-group">
            <p className="pf-admin-nav-label">Configuration</p>
            <nav className="pf-admin-menu" role="tablist" aria-label="Configuration sections">
              {CONFIG_TABS.map((option) => {
                const Icon = option.icon;
                return (
                  <button
                    key={option.key}
                    type="button"
                    role="tab"
                    aria-selected={tab === option.key}
                    className="pf-admin-menu-item"
                    onClick={() => selectTab(option.key)}
                  >
                    <Icon size={17} strokeWidth={2} />
                    {option.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="pf-admin-sidebar-note">
            <ShieldCheck size={14} />
            <span>Every action taken here is logged against your admin account.</span>
          </div>
        </aside>

        {/* ---- main ----------------------------------------------------- */}
        <div className="pf-admin-main">

          {/* Phones: the current section, and the button that opens the drawer — hidden on desktop */}
          <button
            type="button"
            className="pf-admin-mobile-bar"
            aria-expanded={navOpen}
            aria-controls="admin-navigation"
            onClick={() => setNavOpen(true)}
          >
            <Menu size={18} aria-hidden="true" />
            <span>{ALL_TABS.find((option) => option.key === tab)?.label}</span>
            {unreadChatCount > 0 && tab !== 'messages' && (
              <span className="studio-nav-badge" aria-label={`${unreadChatCount} unread messages`}>
                {unreadChatCount > 99 ? '99+' : unreadChatCount}
              </span>
            )}
          </button>

          {/* Per-section header — eyebrow + Fraunces title + description */}
          <header className="pf-admin-section-head">
            <div className="pf-admin-section-copy">
              <p className="pf-admin-section-eyebrow">{meta.eyebrow}</p>
              <h1 className="pf-admin-section-title">{meta.title}</h1>
              <p className="pf-admin-section-desc">{meta.desc}</p>
            </div>
            <div className="pf-admin-section-actions">
              {tab === 'accounts'   && <ExportButton kind="accounts" />}
              {tab === 'organizers' && <ExportButton kind="organizations" />}
              {tab === 'payments'   && <ExportButton kind="payments" />}
              {tab === 'logins'     && <ExportButton kind="logins" />}
            </div>
          </header>

          {/* Section content */}
          <div className="pf-admin-content">
            {tab === 'overview'      && <OverviewPanel onNavigate={setTab} />}
            {tab === 'accounts'      && <AccountsPanel />}
            {tab === 'organizers'    && <OrganizersPanel />}
            {tab === 'messages'      && <ChatWorkspace user={currentUser} embedded />}
            {tab === 'payments'      && <PaymentsPanel onNavigate={(t) => setTab(t as TabKey)} />}
            {tab === 'logins'        && <LoginsPanel />}
            {tab === 'notifications' && <NotificationsPanel />}
            {tab === 'packages'      && <PackagesPanel />}
            {tab === 'images'        && <SiteImagesPanel />}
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

// ---- Overview panel -------------------------------------------------------

function OverviewPanel({ onNavigate }: { onNavigate: (tab: TabKey) => void }) {
  const [data, setData] = useState<PlatformOverview | null>(null);
  const [trials, setTrials] = useState<Account[]>([]);
  const [snapshotMs, setSnapshotMs] = useState(0);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    Promise.all([
      platformApi.adminOverview(),
      platformApi.adminAccounts({ limit: 200 }),
    ])
      .then(([overview, page]) => {
        setData(overview);
        const now = Date.now();
        setSnapshotMs(now);
        const FOURTEEN_DAYS = 14 * 24 * 60 * 60 * 1000;
        const ending = page.rows
          .filter((a) => a.plan?.isTrial && a.plan.expiresAt)
          .filter((a) => {
            const ms = new Date(a.plan!.expiresAt!).getTime() - now;
            return ms <= FOURTEEN_DAYS;
          })
          .sort((a, b) =>
            new Date(a.plan!.expiresAt!).getTime() - new Date(b.plan!.expiresAt!).getTime(),
          );
        setTrials(ending);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load the overview'));
  }, []);

  useEffect(load, [load]);

  if (error) {
    return (
      <div className="pf-error-panel">
        <AlertTriangle size={20} style={{ color: 'var(--sa-bad)', flexShrink: 0, marginTop: 1 }} />
        <div className="pf-error-panel-body">
          <p className="pf-error-panel-title">Could not load overview</p>
          <p className="pf-error-panel-msg">{error}</p>
          <button type="button" className="pf-btn pf-btn-sm" onClick={load}>Retry</button>
        </div>
      </div>
    );
  }

  if (!data) return <SkeletonKpis />;

  const revenue = Object.entries(data.revenueByCurrency);

  return (
    <>
      <div className="pf-grid pf-grid-4">
        <Stat value={data.accounts}            label="Weddings" />
        <Stat value={data.organizers}          label="Organisers" />
        <Stat value={data.activeSubscriptions} label="Paying" accent="paying" />
        <Stat value={data.trials}              label="On free trial" accent="trial" />
      </div>

      <WeddingDateAlerts />

      <div className="pf-grid studio-admin-summary" style={{ marginTop: 18 }}>
        <div className="pf-card">
          <p className="pf-card-title" style={{ marginBottom: 14 }}>Revenue</p>
          {revenue.length === 0 ? (
            <p className="pf-muted" style={{ fontSize: 13, margin: 0 }}>No payments taken yet.</p>
          ) : (
            <div className="pf-grid pf-grid-2" style={{ gap: 10 }}>
              {revenue.map(([currency, amount]) => (
                <Stat key={currency} value={formatMoney(amount, currency)} label={`Total (${currency})`} />
              ))}
              <Stat value={data.paidPayments} label="Successful payments" />
            </div>
          )}
        </div>

        <div className="pf-admin-attention">
          <p className="pf-admin-attention-title">
            <AlertTriangle size={14} />
            Trials ending soon
          </p>
          {trials.length === 0 ? (
            <p className="pf-muted" style={{ fontSize: 13, margin: 0 }}>
              No trials end in the next 14 days.
            </p>
          ) : (
            trials.map((account) => <AttentionRow key={account.id} account={account} snapshotMs={snapshotMs} />)
          )}
        </div>
      </div>

      <h2 className="pf-section-title" style={{ marginTop: 28, marginBottom: 12, fontSize: 15, fontWeight: 700 }}>
        Active packages
      </h2>
      <div className="pf-grid pf-grid-4">
        <Stat value={data.byPlan.memories ?? 0}  label="Memories" />
        <Stat value={data.byPlan.website ?? 0}   label="Wedding Website" />
        <Stat value={data.byPlan.complete ?? 0}  label="Complete" />
      </div>

      <p style={{ marginTop: 20, fontSize: 13 }}>
        <button
          type="button"
          className="pf-btn pf-btn-sm"
          onClick={() => onNavigate('accounts')}
          style={{ textDecoration: 'none' }}
        >
          View all accounts →
        </button>
      </p>
    </>
  );
}

function AttentionRow({ account, snapshotMs }: { account: Account; snapshotMs: number }) {
  const expiresAt = account.plan?.expiresAt ? new Date(account.plan.expiresAt) : null;
  const msLeft = expiresAt ? expiresAt.getTime() - snapshotMs : null;
  const daysLeft = msLeft !== null ? Math.ceil(msLeft / 86_400_000) : null;
  const urgent = daysLeft !== null && daysLeft <= 14;

  return (
    <div className="pf-attention-row">
      <div>
        <div className="pf-attention-name">{account.name}</div>
        <div className="pf-attention-slug">/{account.slug}</div>
      </div>
      <div>
        {daysLeft !== null && (
          <span className={`pf-countdown${urgent ? ' pf-countdown-urgent' : ''}`}>
            {daysLeft <= 0 ? 'Expired' : `${daysLeft}d left`}
          </span>
        )}
      </div>
    </div>
  );
}

function Stat({
  value, label, accent,
}: {
  value: number | string;
  label: string;
  accent?: 'paying' | 'trial';
}) {
  return (
    <div className={`pf-stat${accent ? ` pf-stat-${accent}` : ''}`}>
      <div className="pf-stat-value">{value}</div>
      <div className="pf-stat-label">{label}</div>
    </div>
  );
}

function SkeletonKpis() {
  return (
    <div className="pf-grid pf-grid-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="pf-stat">
          <div className="pf-skeleton-cell" style={{ width: '50%', marginBottom: 8 }} />
          <div className="pf-skeleton-cell" style={{ width: '70%' }} />
        </div>
      ))}
    </div>
  );
}
