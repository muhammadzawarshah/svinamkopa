'use client';

import Link from 'next/link';
import { ArrowUpRight, Bell, CalendarHeart, Heart, Menu, MessageCircle, Palette, ShieldCheck, Users, X } from 'lucide-react';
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
import { platformApi } from '@/lib/platform-api';
import { BRANDING_UPDATED_EVENT } from '@/components/brand/WeddingLogo';
import { CustomerSidebar, type CustomerWorkspace } from './CustomerSidebar';
import { OrganizerNotificationBell } from './OrganizerNotificationBell';
import { AccountMenu } from './AccountMenu';
import { useWorkspaceTheme } from './useWorkspaceTheme';
import { workspaceThemeStyle } from '@/lib/workspace-theme';
import '@/styles/workspace-theme.css';
import { BrandLogo } from '@/components/brand/BrandLogo';

/** Product name — one place, so renaming the business is a one-line change. */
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
export function PlatformShell({ children, customerWorkspace }: { children: React.ReactNode; customerWorkspace?: CustomerWorkspace }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<PlatformUser | null>(null);
  const [branding, setBranding] = useState<{ organizationId: string; logoUrl: string | null } | null>(null);
  const [accountHome, setAccountHome] = useState<{ userId: string; href: string } | null>(null);
  const [ready, setReady] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const workspace = /^\/(dashboard|organizer|superadmin)(\/|$)/.test(pathname);

  const personalColors = useWorkspaceTheme(user?.role === 'organizer_owner' && pathname.startsWith('/organizer') ? user.id : null);
  const isSuperAdmin = pathname === '/superadmin' || pathname.startsWith('/superadmin/');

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
      setBranding(null);
      if (!user?.organizationId || !isOrganizer(user) || !pathname.startsWith('/organizer')) return;
      platformApi.organization().then(org => {
        if (active) setBranding({ organizationId: org.id, logoUrl: org.logoUrl ?? null });
      }).catch(() => { if (active) setBranding(null); });
    };
    refresh();
    window.addEventListener(BRANDING_UPDATED_EVENT, refresh);
    return () => { active = false; window.removeEventListener(BRANDING_UPDATED_EVENT, refresh); };
  }, [user, pathname]);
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
  const paidHome = customerWorkspace ? paidWeddingHome(customerWorkspace) : accountHome?.userId === user?.id ? accountHome?.href : null;
  const logoHome = user?.role === 'platform_super_admin' ? '/superadmin' : isOrganizer(user) ? '/organizer' : user ? (paidHome ?? '/dashboard') : '/';
  const memberRole = user?.role === 'organizer_staff' ? (user.jobRole ? staffJobRoleLabel(user.jobRole) : 'Team member') : null;
  const organizerLogo = user?.organizationId === branding?.organizationId && pathname.startsWith('/organizer') ? branding?.logoUrl : null;

  const signOut = () => {
    clearPlatformSession();
    router.push('/login');
  };

  if (workspace) {
    const organizer = pathname.startsWith('/organizer');
    const customerSite = customerWorkspace?.tenant && (customerWorkspace.entitlement?.features.includes('website') || customerWorkspace.entitlement?.features.includes('memories'))
      ? `${customerWorkspace.entitlement?.features.includes('website') ? '/website' : '/memories'}?tenant=${encodeURIComponent(customerWorkspace.tenant.slug)}` : null;
    const headerAction = organizer ? { href: '/organizer', label: 'View weddings' }
      : isSuperAdmin ? { href: '/#packages', label: 'View packages' }
      : customerSite ? { href: customerSite, label: customerWorkspace?.entitlement?.features.includes('website') ? 'View wedding' : 'View memories' }
      : { href: '/dashboard/package', label: 'My package' };
    const links = [{href:'/organizer',label:'My weddings',icon:CalendarHeart},{href:'/organizer/team',label:'Team members',icon:Users},{href:'/organizer/messages',label:'Messages',icon:MessageCircle},{href:'/organizer/notifications',label:'Notifications',icon:Bell},{href:'/organizer/appearance',label:'Appearance',icon:Palette}].filter(link => !['/organizer/team', '/organizer/appearance'].includes(link.href) || user?.role === 'organizer_owner');
    return <div data-workspace-theme={personalColors ? 'custom' : undefined} style={personalColors ? workspaceThemeStyle(personalColors) : undefined} className={`pf pf-workspace${isSuperAdmin ? ' pf-workspace-admin' : ''}${pathname === '/organizer/messages' ? ' pf-workspace-messages' : ''}`}>
      <a className="studio-skip" href="#workspace-main">Skip to content</a>
      <div className="pf-shell">
        <header className="studio-topbar">
          <Link href={logoHome} className="studio-brand"><span className="studio-brand-icon"><BrandLogo height={42} logoUrl={organizerLogo} /></span><span>Svinamkopa<small>Your moments, forever</small></span></Link>
          <div className="studio-context"><span />{isSuperAdmin ? 'Platform administration' : organizer ? (memberRole ? `${memberRole} workspace` : 'Organiser workspace') : 'Your wedding workspace'}</div>
          <div className="studio-top-actions">
            <Link href={headerAction.href} className="studio-package-link">{headerAction.label} <ArrowUpRight size={15} /></Link>
            {ready && user && isOrganizer(user) && <OrganizerNotificationBell key={user.id} />}
            {ready && user && <AccountMenu key={`${user.id}:${pathname}`} user={user} roleLabel={isSuperAdmin ? 'Administrator' : organizer ? (memberRole ?? 'Wedding organiser') : user.role === 'client' ? 'Wedding client' : 'Wedding owner'} initials={initials(user)} onSignOut={signOut} />}
            {!isSuperAdmin && <button type="button" className="studio-icon-button studio-menu-toggle" aria-expanded={menuOpen} aria-controls="studio-navigation" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} onClick={()=>setMenuOpen(!menuOpen)}>{menuOpen ? <X size={20}/> : <Menu size={20}/>}</button>}
          </div>
        </header>
        <div className={`studio-workspace-body${isSuperAdmin ? ' studio-workspace-full' : ''}`}>
          {!isSuperAdmin && <aside className={`studio-rail${!organizer ? ' studio-customer-rail' : ''}${menuOpen ? ' is-open' : ''}`} id="studio-navigation">
            {!organizer ? <CustomerSidebar workspace={customerWorkspace} closeMenu={() => setMenuOpen(false)} /> : <>
            <p className="studio-nav-label">Workspace</p>
            <nav aria-label="Workspace navigation">{links.map(({href,label,icon:Icon})=><Link key={href} href={href} onClick={()=>setMenuOpen(false)} aria-current={!href.includes('#') && (pathname===href || (href==='/organizer' && pathname.startsWith('/organizer/weddings/'))) ? 'page' : undefined}><Icon size={18}/><span>{label}</span></Link>)}</nav>
            <div className="studio-rail-note"><span className="studio-note-icon"><Heart size={20}/></span><strong>A little planning.<br/>A lifetime of memories.</strong><p>Everything for your special day, together in one place.</p></div>
            </>}
            <div className="studio-rail-footer"><ShieldCheck size={16}/><span>Your private workspace</span></div>
          </aside>}
          <main className="studio-main" id="workspace-main" tabIndex={-1}>{children}</main>
        </div>
      </div>
    </div>;
  }

  return (
    <div className="pf">
      <div className="pf-shell">
        <nav className="pf-nav">
          <Link href={logoHome} className="pf-brand">
            <span className="pf-brand-mark"><BrandLogo height={40} /></span>
            {PRODUCT_NAME}
          </Link>

          {/* Platform mode badge — only on the superadmin console */}
          {isSuperAdmin && (
            <span className="pf-admin-badge" aria-label="Platform mode active">
              ⚡ Platform mode
            </span>
          )}

          <div className="pf-nav-links">
            <Link href="/#packages" className="pf-btn pf-btn-sm">Packages</Link>
            {/* Until the session has been read, render neither state — a flash
                of "Sign in" for a signed-in customer looks like a logout. */}
            {ready && user && (
              <>
                {/* An organiser has no single workspace to call a dashboard —
                    their home is the list of weddings they run. */}
                {isOrganizer(user) ? (
                  <Link
                    href="/organizer"
                    className="pf-btn pf-btn-sm"
                    aria-current={pathname === '/organizer' ? 'page' : undefined}
                  >
                    My weddings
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
                <AccountMenu key={`${user.id}:${pathname}`} user={user} roleLabel={user.role === 'organizer_staff' ? (memberRole ?? 'Team member') : user.role === 'organizer_owner' ? 'Wedding organiser' : user.role === 'platform_super_admin' ? 'Administrator' : user.role === 'client' ? 'Wedding client' : 'Wedding owner'} initials={initials(user)} onSignOut={signOut} />
              </>
            )}
            {ready && !user && (
              <>
                <Link href="/login" className="pf-btn pf-btn-sm">Sign in</Link>
                <Link href="/signup" className="pf-btn pf-btn-sm pf-btn-primary">Get started</Link>
              </>
            )}

            {/* Admin initials + email — only visible on the superadmin console */}
            {isSuperAdmin && ready && user && (
              <div className="pf-admin-user">
                <span className="pf-admin-user-email">{user.email}</span>
                <div className="pf-admin-avatar" aria-label={`Signed in as ${user.fullName || user.email}`}>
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
