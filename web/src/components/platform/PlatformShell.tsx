'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, Bell, Building2, CalendarHeart, ClipboardList, CreditCard, Headset, Inbox, LogOut, Menu, MessageCircle, ShieldCheck, X } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  clearPlatformSession,
  isOrganizer,
  readPlatformUser,
  readPlatformToken,
  storePlatformSession,
  PLATFORM_SESSION_EVENT,
  type PlatformUser,
} from '@/lib/platform-session';
import '@/styles/platform.css';
import { staffJobRoleLabel } from '@/lib/staff-job-roles';
import { paidWeddingHome } from '@/lib/subscriber-navigation';
import { platformApi, TEAM_CHAT_UNREAD_CHANGED, type DashboardAccess } from '@/lib/platform-api';
import { BRANDING_UPDATED_EVENT } from '@/components/brand/WeddingLogo';
import { CustomerSidebar, type CustomerWorkspace } from './CustomerSidebar';
import { TrialExpiredLockScreen, TrialStatusBanner, TrialWelcomeModal } from './DashboardTrialOverlay';
import { OrganizerNotificationBell } from './OrganizerNotificationBell';
import { SuperAdminNotificationBell } from './SuperAdminNotificationBell';
import { AccountMenu } from './AccountMenu';
import { RailNav, type RailGroup, type RailItem } from './RailNav';
import { useWorkspaceTheme } from './useWorkspaceTheme';
import { workspaceThemeStyle } from '@/lib/workspace-theme';
import '@/styles/workspace-theme.css';
import '@/styles/customer-dashboard.css';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { OnPageEditor } from '@/components/OnPageEditor';
import { SiteLangSwitch } from '@/components/LanguageProvider';
import { resolveMedia } from '@/lib/config';
import { useTableLabels } from '@/lib/use-table-labels';
import { useDrawer } from '@/lib/use-drawer';

/** Product name â€” one place, so renaming the business is a one-line change. */
export const PRODUCT_NAME = 'Svinamkopa';

/** Two-letter initials from a full name or email. */
function initials(user: PlatformUser): string {
  const name = user.fullName?.trim();
  if (name) {
    const parts = name.split(/\s+/);
    return parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : name.slice(0, 2).toUpperCase();
  }
  return user.email.slice(0, 2).toUpperCase();
}

/**
 * Chrome for every product page. It reads the session on the client only:
 * these pages are statically rendered and the signed-in state must not leak
 * into a cached HTML response.
 */
export function PlatformShell({ children, customerWorkspace, railNav }: {
  children: React.ReactNode;
  customerWorkspace?: CustomerWorkspace;
  /** Custom rail contents (the super admin console's tabs); receives a callback that closes the phone drawer. */
  railNav?: (closeMenu: () => void) => React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<PlatformUser | null>(null);
  const [branding, setBranding] = useState<{ organizationId: string; name: string | null; logoUrl: string | null } | null>(null);
  const [accountHome, setAccountHome] = useState<{ userId: string; href: string } | null>(null);
  const [ready, setReady] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useTableLabels();
  const businessName = ['sales', 'marketing', 'finance', 'accounts'].find(name => pathname === `/${name}` || pathname.startsWith(`/${name}/`));
  const businessLabel = businessName ? businessName[0].toUpperCase() + businessName.slice(1) : null;
  const workspace = /^\/(dashboard|organizer|superadmin|support|sales|marketing|finance|accounts)(\/|$)/.test(pathname);

  const personalColors = useWorkspaceTheme(user?.role === 'organizer_owner' && pathname.startsWith('/organizer') ? user.id : null);
  const isSuperAdmin = !!businessName || pathname === '/superadmin' || pathname.startsWith('/superadmin/');
  const isSupport = pathname === '/support' || pathname.startsWith('/support/');
  const isMessagesRoute =
    pathname === '/organizer/messages' ||
    pathname === '/support' ||
    pathname === '/support/messages';
  const [unreadState, setUnreadChatCount] = useState(0);
  const [accessState, setDashboardAccess] = useState<DashboardAccess | null>(null);
  const [welcomeBusy, setWelcomeBusy] = useState(false);

  const isTrialManagedWorkspace =
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/') ||
    pathname === '/organizer' ||
    pathname.startsWith('/organizer/');
  const onPackagePage = pathname === '/dashboard/package' || pathname === '/organizer/credits';
  // Trial state and the unread badge only exist for the roles that have them; for
  // anyone else they read as empty rather than being reset inside an effect.
  const accessEligible = ready && !!user && isTrialManagedWorkspace && ['owner', 'client', 'organizer_owner', 'organizer_staff'].includes(user.role);
  const dashboardAccess = accessEligible ? accessState : null;
  const trialLocked = isTrialManagedWorkspace && !!dashboardAccess?.locked;
  const unreadEligible = ready && !!user && !trialLocked && ['organizer_owner', 'organizer_staff', 'platform_super_admin', 'platform_support'].includes(user.role);
  const unreadChatCount = unreadEligible ? unreadState : 0;

  useEffect(() => {
    if (!accessEligible || !user) return;
    const token = readPlatformToken();
    if (!token) return;
    let active = true;
    platformApi.me().then(account => {
      if (active && readPlatformToken() === token && account.user.id === user.id) {
        setDashboardAccess(account.dashboardAccess ?? null);
      }
    }).catch(() => undefined);
    return () => { active = false; };
  }, [accessEligible, user, pathname]);

  useEffect(() => {
    if (!unreadEligible) return;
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
  }, [unreadEligible]);

  useEffect(() => {
    const sync = () => setUser(readPlatformUser());
    sync();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReady(true);
    window.addEventListener(PLATFORM_SESSION_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PLATFORM_SESSION_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      // 1. If organizer owner or staff
      if (user?.organizationId && isOrganizer(user)) {
        platformApi.organization().then(org => {
          if (active) setBranding({ organizationId: org.id, name: org.name || null, logoUrl: org.logoUrl ?? null });
        }).catch(() => { if (active) setBranding(null); });
        return;
      }
      // 2. If client (couple) whose wedding belongs to an organizer
      if (user && ['owner', 'client'].includes(user.role)) {
        platformApi.me().then(account => {
          if (active && account.organization) {
            setBranding({
              organizationId: account.organization.id,
              name: account.organization.name || null,
              logoUrl: account.organization.logoUrl ?? null,
            });
          } else if (active) {
            setBranding(null);
          }
        }).catch(() => { if (active) setBranding(null); });
        return;
      }
      setBranding(null);
    };
    refresh();
    window.addEventListener(BRANDING_UPDATED_EVENT, refresh);
    return () => { active = false; window.removeEventListener(BRANDING_UPDATED_EVENT, refresh); };
  }, [user, customerWorkspace, pathname]);

  // Refresh existing logins too, so team labels do not require signing in again.
  useEffect(() => {
    let active = true;
    let fetching = false;
    const refresh = async () => {
      const token = readPlatformToken();
      const current = readPlatformUser();
      if (!token || current?.role !== 'organizer_staff' || fetching) return;
      fetching = true;
      try {
        const result = await platformApi.me();
        if (active && readPlatformToken() === token && readPlatformUser()?.id === result.user.id &&
          readPlatformUser()?.jobRole !== result.user.jobRole) {
          storePlatformSession(token, result.user);
        }
      } catch { /* Keep the last known label when temporarily offline. */ }
      finally { fetching = false; }
    };
    void refresh();
    window.addEventListener('focus', refresh);
    return () => { active = false; window.removeEventListener('focus', refresh); };
  }, [pathname]);

  useEffect(() => {
    if (customerWorkspace || !user || !['owner', 'client'].includes(user.role)) return;
    const token = readPlatformToken();
    let active = true;
    platformApi.me().then(account => {
      if (active && readPlatformToken() === token && account.user.id === user.id) setAccountHome({ userId: user.id, href: paidWeddingHome(account) ?? '/' });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [customerWorkspace, user, pathname]);

  // Below 800px the rail is a drawer from the left.
  useDrawer(menuOpen, () => setMenuOpen(false), '(min-width: 801px)');

  const paidHome = customerWorkspace ? paidWeddingHome(customerWorkspace) : accountHome?.userId === user?.id ? accountHome?.href : null;
  const logoHome = businessName ? `/${businessName}` :
    user?.role === 'platform_super_admin'
      ? '/superadmin'
      : user?.role === 'platform_support'
        ? '/support'
        : isOrganizer(user)
          ? '/organizer'
          : user
            ? (paidHome ?? '/dashboard')
            : '/';
  const memberRole = user?.role === 'organizer_staff' ? (user.jobRole ? staffJobRoleLabel(user.jobRole) : 'Team member') : null;
  const organizerLogo = branding?.logoUrl ?? null;
  const organizerName = branding?.name ?? null;

  const signOut = () => {
    clearPlatformSession();
    router.push('/login');
  };

  const acknowledgeTrialWelcome = async (redirectHref?: string) => {
    setWelcomeBusy(true);
    try {
      await platformApi.markTrialWelcomeSeen();
    } catch {
      /* Dismiss locally even if the network hiccups; it will sync next load. */
    } finally {
      setDashboardAccess(prev => (prev ? { ...prev, showWelcome: false } : prev));
      setWelcomeBusy(false);
      if (redirectHref) router.push(redirectHref);
    }
  };

  if (workspace) {
    const organizer = pathname.startsWith('/organizer');
    const organizerOwner = organizer && user?.role === 'organizer_owner';
    const customerSite = customerWorkspace?.tenant && (customerWorkspace.entitlement?.features.includes('website') || customerWorkspace.entitlement?.features.includes('memories'))
      ? `${customerWorkspace.entitlement?.features.includes('website') ? '/website' : '/memories'}?tenant=${encodeURIComponent(customerWorkspace.tenant.slug)}` : null;
    const headerAction = trialLocked
      ? (dashboardAccess?.canPurchase ? { href: dashboardAccess.packageHref, label: 'Buy package' } : null)
      : organizer
        ? { href: '/organizer', label: 'View weddings' }
        : isSupport
          ? { href: '/support/messages', label: 'Open messages' }
          : isSuperAdmin
            ? null
            : customerSite
              ? { href: customerSite, label: customerWorkspace?.entitlement?.features.includes('website') ? 'View wedding' : 'View memories' }
              : { href: '/dashboard/package', label: 'My package' };
    const owner = user?.role === 'organizer_owner';
    const isCurrent = (href: string) => pathname === href || (href === '/organizer' && pathname.startsWith('/organizer/weddings/'));
    const messagesBadge = unreadChatCount > 0 ? (
      <span className="studio-nav-badge" aria-label={`${unreadChatCount} unread messages`}>
        {unreadChatCount > 99 ? '99+' : unreadChatCount}
      </span>
    ) : undefined;
    const link = (href: string, label: string, icon: RailItem['icon'], badge?: RailItem['badge']): RailItem => ({ key: href, href, label, icon, current: isCurrent(href), badge });
    const dropdown = (key: string, label: string, icon: RailItem['icon'], children: { href: string; label: string; show?: boolean }[]): RailItem => ({
      key, href: children[0]?.href ?? '#', label, icon,
      children: children.filter(child => child.show !== false).map(child => ({ href: child.href, label: child.label, current: isCurrent(child.href) })),
    });
    // Organisers: weddings first, the planning tools in one dropdown, studio settings (owners only) in another.
    const organizerGroups: RailGroup[] = trialLocked
      ? [{ label: 'Unlock dashboard', items: [link('/organizer/credits', 'Credits & packages', CreditCard)] }]
      : [
          {
            label: 'Workspace',
            items: [
              link('/organizer', 'Weddings', CalendarHeart),
              dropdown('planning', 'Planning', ClipboardList, [
                { href: '/organizer/tasks', label: 'Tasks' },
                { href: '/organizer/calendar', label: 'Calendar' },
                { href: '/organizer/meetings', label: 'Meetings', show: owner },
                { href: '/organizer/budget', label: 'Wedding budgets', show: owner },
              ]),
              ...(owner ? [link('/organizer/pipeline', 'Enquiries', Inbox)] : []),
            ],
          },
          {
            label: 'Inbox',
            items: [
              link('/organizer/messages', 'Messages', MessageCircle, messagesBadge),
              link('/organizer/notifications', 'Notifications', Bell),
            ],
          },
          {
            label: 'Studio',
            items: owner ? [
              dropdown('studio', 'Settings', Building2, [
                { href: '/organizer/team', label: 'Team' },
                { href: '/organizer/branding', label: 'Branding' },
                { href: '/organizer/appearance', label: 'Appearance' },
              ]),
              link('/organizer/credits', 'Credits & packages', CreditCard),
            ] : [],
          },
        ];
    const supportGroups: RailGroup[] = [{
      label: 'Support Desk',
      items: [
        link('/support', 'Support desk', Headset),
        link('/support/messages', 'Organizer messages', MessageCircle, messagesBadge),
      ],
    }];
    const showRail = !isSuperAdmin || !!railNav;
    const customerRail = !organizer && !isSupport && !isSuperAdmin;

    return <div data-workspace-theme={personalColors ? 'custom' : undefined} data-wedding-edit-page={organizerOwner ? 'organizer' : undefined} style={personalColors ? workspaceThemeStyle(personalColors) : undefined} className={`pf pf-workspace${customerRail ? ' pf-workspace-customer' : ''}${isSuperAdmin && !isMessagesRoute ? ' pf-workspace-admin' : ''}${isMessagesRoute ? ' pf-workspace-messages' : ''}`}>
      {organizerOwner && user && <OnPageEditor key={user.id} page="organizer" userId={user.id} />}
      <a className="studio-skip" href="#workspace-main">Skip to content</a>
      <div className="pf-shell">
        <header className="studio-topbar">
          {/* Main website logo and name â€” ALWAYS at its original place */}
          <Link href={logoHome} className="studio-brand" title={PRODUCT_NAME}>
            <span className="studio-brand-icon"><BrandLogo height={42} /></span>
            <span className="studio-brand-copy">
              <strong className="studio-brand-name">{PRODUCT_NAME}</strong>
              <small>{isSuperAdmin ? (businessLabel ? `${businessLabel} workspace` : 'Platform administration') : 'Wedding Studio Suite'}</small>
            </span>
          </Link>

          {/* Organizer / Studio branding adjusted cleanly in the navbar */}
          {organizerName && (
            <div className="studio-org-block" title={`Studio: ${organizerName}`}>
              <span className="studio-org-divider" aria-hidden="true" />
              {organizerLogo && (
                <span className="studio-org-logo-wrap">
                  <Image
                    src={resolveMedia(organizerLogo)}
                    alt={organizerName}
                    width={38}
                    height={38}
                    className="studio-org-logo"
                    unoptimized
                  />
                </span>
              )}
              <div className="studio-org-text">
                <strong className="studio-org-name">{organizerName}</strong>
                <small className="studio-org-sub">{isOrganizer(user) ? 'Studio' : 'Organized by'}</small>
              </div>
            </div>
          )}

          <div className="studio-context"><span />{isSuperAdmin ? (businessLabel ? `${businessLabel} workspace` : 'Platform administration') : isSupport ? 'Support team workspace' : organizer ? (memberRole ? `${memberRole} workspace` : 'Organiser workspace') : 'Your wedding workspace'}</div>
          <div className="studio-top-actions">
            {organizerOwner && <div className="studio-editor-launcher" id="organizer-editor-launcher" />}
            <SiteLangSwitch />
            {headerAction && pathname !== headerAction.href && (
              <Link href={headerAction.href} className="studio-package-link">
                <span>{headerAction.label}</span>
                {headerAction.href.includes('/messages') && unreadChatCount > 0 && (
                  <span className="studio-nav-badge studio-nav-badge-topbar">{unreadChatCount > 99 ? '99+' : unreadChatCount}</span>
                )}
                <ArrowUpRight size={15} />
              </Link>
            )}
            {ready && user && isOrganizer(user) && !trialLocked && <OrganizerNotificationBell key={user.id} />}
            {ready && user && user.role === 'platform_super_admin' && <SuperAdminNotificationBell key={user.id} />}
            {ready && user && <AccountMenu key={`${user.id}:${pathname}`} user={user} roleLabel={isSuperAdmin ? (businessLabel ? `${businessLabel} team` : 'Administrator') : isSupport ? 'Support team' : organizer ? (memberRole ?? 'Wedding organiser') : user.role === 'client' ? 'Wedding client' : 'Wedding owner'} initials={initials(user)} onSignOut={signOut} />}
            {showRail && <button type="button" className="studio-icon-button studio-menu-toggle" aria-expanded={menuOpen} aria-controls="studio-navigation" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} onClick={()=>setMenuOpen(!menuOpen)}><Menu size={20}/></button>}
          </div>
        </header>
        <div className={`studio-workspace-body${!showRail ? ' studio-workspace-full' : ''}`}>
          {showRail && <div className={`studio-rail-scrim${menuOpen ? ' is-open' : ''}`} aria-hidden="true" onClick={()=>setMenuOpen(false)} />}
          {showRail && <aside className={`studio-rail${customerRail ? ' studio-customer-rail' : ''}${menuOpen ? ' is-open' : ''}`} id="studio-navigation">
            <div className="studio-rail-head">
              <span className="studio-brand-icon"><BrandLogo height={36} /></span>
              <strong>{PRODUCT_NAME}</strong>
              <button type="button" className="studio-icon-button" aria-label="Close navigation" onClick={()=>setMenuOpen(false)}><X size={18}/></button>
            </div>
            {railNav ? railNav(() => setMenuOpen(false)) : customerRail ? (
              <CustomerSidebar
                workspace={customerWorkspace ? {
                  ...customerWorkspace,
                  organization: branding ? { id: branding.organizationId, name: branding.name ?? '', logoUrl: branding.logoUrl } : null,
                } : undefined}
                closeMenu={() => setMenuOpen(false)}
                trialLocked={trialLocked}
              />
            ) : <RailNav groups={isSupport ? supportGroups : organizerGroups} closeMenu={() => setMenuOpen(false)} />}
            {/* The super admin's rail has no footer note. */}
            {!customerRail && !(isSuperAdmin && !businessLabel) && <div className="studio-rail-footer"><ShieldCheck size={16}/><span>{isSuperAdmin ? `${businessLabel} workspace` : isSupport ? 'Official support desk' : 'Your private workspace'}</span></div>}
            {/* Phone/tablet drawer only: the top-bar profile menu is hidden there. */}
            <button type="button" className="studio-rail-signout" onClick={()=>{setMenuOpen(false);signOut();}}><LogOut size={18} aria-hidden="true"/><span>Sign out</span></button>
          </aside>}
          <main className="studio-main" id="workspace-main" tabIndex={-1}>
            {trialLocked && !onPackagePage && dashboardAccess ? (
              <TrialExpiredLockScreen
                access={dashboardAccess}
                isOrganizerAccount={organizer}
                onSignOut={signOut}
              />
            ) : (
              <>
                {isTrialManagedWorkspace && dashboardAccess && (
                  <TrialStatusBanner access={dashboardAccess} onPackagePage={onPackagePage} />
                )}
                {children}
              </>
            )}
          </main>
        </div>
      </div>
      {isTrialManagedWorkspace && dashboardAccess?.showWelcome && (
        <TrialWelcomeModal
          access={dashboardAccess}
          isOrganizerAccount={organizer}
          fullName={user?.fullName}
          busy={welcomeBusy}
          onStart={() => void acknowledgeTrialWelcome()}
          onViewPackages={() => void acknowledgeTrialWelcome(dashboardAccess.packageHref)}
        />
      )}
    </div>;
  }

  return (
    <div className="pf">
      <div className="pf-shell">
        <nav className="pf-nav">
          <div className="pf-brand-group">
            <Link href={logoHome} className="pf-brand">
              <span className="pf-brand-mark"><BrandLogo height={40} /></span>
              {PRODUCT_NAME}
            </Link>
            {organizerName && (
              <div className="pf-org-badge" title={`Organization: ${organizerName}`}>
                <span className="pf-org-separator" aria-hidden="true" />
                {organizerLogo && (
                  <Image
                    src={resolveMedia(organizerLogo)}
                    alt={organizerName}
                    width={24}
                    height={24}
                    className="pf-org-logo"
                    unoptimized
                  />
                )}
                <span className="pf-org-name">{organizerName}</span>
              </div>
            )}
          </div>

          {/* Platform mode badge â€” only on the superadmin console */}
          {isSuperAdmin && (
            <span className="pf-admin-badge" aria-label="Platform mode active">
              âš¡ Platform mode
            </span>
          )}

          <div className="pf-nav-links">
            <SiteLangSwitch />
            <Link href="/#packages" className="pf-btn pf-btn-sm">Packages</Link>
            {ready && user && (
              <>
                {isOrganizer(user) ? (
                  <Link
                    href="/organizer"
                    className="pf-btn pf-btn-sm"
                    aria-current={pathname === '/organizer' ? 'page' : undefined}
                  >
                    My weddings
                  </Link>
                ) : user.role === 'platform_support' ? (
                  <Link
                    href="/support"
                    className="pf-btn pf-btn-sm"
                    aria-current={isSupport ? 'page' : undefined}
                  >
                    Support desk
                  </Link>
                ) : (
                  <Link href="/dashboard" className="pf-btn pf-btn-sm">Dashboard</Link>
                )}
                {user.role === 'platform_super_admin' && (
                  <Link
                    href="/superadmin"
                    className="pf-btn pf-btn-sm"
                    aria-current={isSuperAdmin ? 'page' : undefined}
                  >
                    Platform
                  </Link>
                )}
                <AccountMenu key={`${user.id}:${pathname}`} user={user} roleLabel={user.role === 'organizer_staff' ? (memberRole ?? 'Team member') : user.role === 'organizer_owner' ? 'Wedding organiser' : user.role === 'platform_super_admin' ? 'Administrator' : user.role === 'platform_support' ? 'Support team' : user.role === 'client' ? 'Wedding client' : 'Wedding owner'} initials={initials(user)} onSignOut={signOut} />
              </>
            )}
            {ready && !user && (
              <>
                <Link href="/login" className="pf-btn pf-btn-sm">Sign in</Link>
                <Link href="/signup" className="pf-btn pf-btn-sm pf-btn-primary">Get started</Link>
              </>
            )}

            {isSuperAdmin && ready && user && (
              <div className="pf-admin-user">
                <span className="pf-admin-user-email">{user.email}</span>
                <div className="pf-admin-avatar notranslate" translate="no" aria-label={`Signed in as ${user.fullName || user.email}`}>
                  {initials(user)}
                </div>
              </div>
            )}
          </div>
        </nav>
        {children}
      </div>
    </div>
  );
}
