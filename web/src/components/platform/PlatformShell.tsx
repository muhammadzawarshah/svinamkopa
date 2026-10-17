'use client';

import Link from 'next/link';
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
  const [ready, setReady] = useState(false);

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

  const signOut = () => {
    clearPlatformSession();
    router.push('/login');
  };

  return (
    <div className="pf">
      <div className="pf-shell">
        <nav className="pf-nav">
          <Link href="/pricing" className="pf-brand">
            <span className="pf-brand-mark"><BrandLogo /></span>
            {PRODUCT_NAME}
          </Link>

          {/* Platform mode badge — only on the superadmin console */}
          {isSuperAdmin && (
            <span className="pf-admin-badge" aria-label="Platform mode active">
              ⚡ Platform mode
            </span>
          )}

          <div className="pf-nav-links">
            <Link href="/pricing" className="pf-btn pf-btn-sm">Packages</Link>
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
