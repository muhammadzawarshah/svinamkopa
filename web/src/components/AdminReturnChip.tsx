'use client';

import Link from 'next/link';
import '@/styles/owner-shortcuts.css';
import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { Images, LayoutDashboard, SlidersHorizontal } from 'lucide-react';
import { platformHomePath, subscribeToPlatformSession } from '@/lib/platform-session';
import { withTenant } from '@/lib/site-home';
import { readAdminSession, subscribeToSuperAdminSession } from '@/lib/super-admin-session';

/**
 * The way back out of the wedding site, for the people who run it.
 *
 * The site itself has no link to its own setup — it is a guest-facing page and
 * should stay that way — so an owner or organiser who left the dashboard had
 * no route back except typing the URL. This shows only to a browser that
 * actually holds an admin session, which no guest ever does.
 *
 * Bottom left: the chat launcher and the preview countdown both live in the
 * opposite corner.
 */
export function AdminReturnChip() {
  const pathname = usePathname();
  const signedIn = useSyncExternalStore(
    subscribeToSuperAdminSession,
    () => readAdminSession() !== null,
    () => false,
  );
  const productHome = useSyncExternalStore(subscribeToPlatformSession, platformHomePath, () => '');

  // The dashboard has its own sidebar over the whole screen; a floating
  // shortcut there would only be in the way of it.
  if (!signedIn || pathname === '/admin' || pathname.startsWith('/admin/')) return null;

  // No link to the page you are already on.
  const onMemories = pathname === '/memories' || pathname.startsWith('/memories/');

  return (
    <div className="wedding-owner-shortcuts">
      <nav aria-label="Wedding owner shortcuts">
        <Link href={withTenant('/admin')}><SlidersHorizontal size={15} />Site setup</Link>
        {!onMemories && <Link href={withTenant('/memories')}><Images size={15} />Memories</Link>}
        {productHome && <Link href={productHome}><LayoutDashboard size={15} />Dashboard</Link>}
      </nav>

    </div>
  );
}
