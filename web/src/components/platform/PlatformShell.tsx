'use client';

import Link from 'next/link';
import { ArrowUpRight, CalendarHeart, CreditCard, Heart, LayoutDashboard, LogOut, Menu, MessageCircle, Settings2, ShieldCheck, Users, X } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  clearPlatformSession,
  isOrganizer,
  readPlatformUser,
  PLATFORM_SESSION_EVENT,
  type PlatformUser,
} from '@/lib/platform-session';
import '@/styles/platform.css';
import { platformApi } from '@/lib/platform-api';
import { BRANDING_UPDATED_EVENT } from '@/components/brand/WeddingLogo';
import { BrandLogo } from '@/components/brand/BrandLogo';

/** Product name — one place, so renaming the business is a one-line change. */
export const PRODUCT_NAME = 'Wedding Studio';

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
export function PlatformShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<PlatformUser | null>(null);
  const [branding, setBranding] = useState<{ organizationId: string; logoUrl: string | null } | null>(null);
  const [ready, setReady] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const workspace = /^\/(dashboard|organizer|superadmin)(\/|$)/.test(pathname);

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
  const organizerLogo = user?.organizationId === branding?.organizationId && pathname.startsWith('/organizer') ? branding?.logoUrl : null;

  const signOut = () => {
    clearPlatformSession();
    router.push('/login');
  };

  if (workspace) {
    const organizer = pathname.startsWith('/organizer');
    const links = organizer
      ? [{href:'/organizer',label:'My weddings',icon:CalendarHeart},{href:'/organizer/team',label:'Team members',icon:Users},{href:'/organizer/messages',label:'Messages',icon:MessageCircle}].filter(link => link.href !== '/organizer/team' || user?.role === 'organizer_owner')
      : [{href:'/dashboard',label:'Overview',icon:LayoutDashboard},{href:'/dashboard#site-setup',label:'Wedding setup',icon:Heart},...(user?.role === 'client' ? [] : [{href:'/dashboard#billing',label:'Packages & billing',icon:CreditCard}]),{href:'/dashboard#account',label:'Account settings',icon:Settings2}];
    return <div className={`pf pf-workspace${isSuperAdmin ? ' pf-workspace-admin' : ''}${pathname === '/organizer/messages' ? ' pf-workspace-messages' : ''}`}>
      <a className="studio-skip" href="#workspace-main">Skip to content</a>
      <div className="pf-shell">
        <header className="studio-topbar">
          <Link href="/" className="studio-brand"><span className="studio-brand-icon"><BrandLogo height={42} logoUrl={organizerLogo} /></span><span>Wedding Studio<small>Your moments, forever</small></span></Link>
          <div className="studio-context"><span />{isSuperAdmin ? 'Platform administration' : organizer ? 'Organiser workspace' : 'Your wedding workspace'}</div>
          <div className="studio-top-actions">
            <Link href="/#packages" className="studio-package-link">View packages <ArrowUpRight size={15} /></Link>
            {ready && user && <><div className="studio-user"><span className="studio-avatar">{initials(user)}</span><span><strong>{user.fullName || 'My account'}</strong><small>{isSuperAdmin ? 'Administrator' : organizer ? 'Wedding organiser' : 'Wedding account'}</small></span></div><button type="button" className="studio-icon-button" onClick={signOut} aria-label="Sign out" title="Sign out"><LogOut size={18} /></button></>}
            {!isSuperAdmin && <button type="button" className="studio-icon-button studio-menu-toggle" aria-expanded={menuOpen} aria-controls="studio-navigation" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} onClick={()=>setMenuOpen(!menuOpen)}>{menuOpen ? <X size={20}/> : <Menu size={20}/>}</button>}
          </div>
        </header>
        <div className={`studio-workspace-body${isSuperAdmin ? ' studio-workspace-full' : ''}`}>
          {!isSuperAdmin && <aside className={`studio-rail${menuOpen ? ' is-open' : ''}`} id="studio-navigation">
            <p className="studio-nav-label">Workspace</p>
            <nav aria-label="Workspace navigation">{links.map(({href,label,icon:Icon})=><Link key={href} href={href} onClick={()=>setMenuOpen(false)} aria-current={!href.includes('#') && (pathname===href || (href==='/organizer' && pathname.startsWith('/organizer/weddings/'))) ? 'page' : undefined}><Icon size={18}/><span>{label}</span></Link>)}</nav>
            <div className="studio-rail-note"><span className="studio-note-icon"><Heart size={20}/></span><strong>A little planning.<br/>A lifetime of memories.</strong><p>Everything for your special day, together in one place.</p></div>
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
          <Link href="/" className="pf-brand">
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
                <button type="button" className="pf-btn pf-btn-sm" onClick={signOut}>Sign out</button>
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
