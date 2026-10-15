'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { platformHomePath, subscribeToPlatformSession } from '@/lib/platform-session';

/**
 * The landing page is statically rendered and used to be the same for
 * everybody: "Sign in" and "Get started", even for a customer who was signed
 * in and had just come from their own dashboard. Since `/` redirects here,
 * that was the first thing an owner saw on leaving their wedding — and it
 * read as having been signed out, so they signed in again.
 *
 * The session is read as an external store rather than during render: the
 * server cannot see localStorage, so the signed-out markup is what gets
 * cached, and the signed-in version replaces it on hydration.
 */
function useHome(): string {
  return useSyncExternalStore(subscribeToPlatformSession, platformHomePath, () => '');
}

/** Header, top right. */
export function HeaderSessionLinks() {
  const home = useHome();
  if (home) {
    return <Link className="lp-btn" href={home}>Your dashboard</Link>;
  }

  return (
    <>
      <Link className="lp-navlink" href="/login">Sign in</Link>
      <Link className="lp-btn" href="/signup">Get started</Link>
    </>
  );
}

/** Hero call to action: nobody signed in needs a second free trial. */
export function HeroSessionCta() {
  const home = useHome();
  return home
    ? <Link className="lp-btn" href={home}>Open your dashboard <ArrowRight /></Link>
    : <Link className="lp-btn" href="/signup">Start your free 14 days <ArrowRight /></Link>;
}

/** Header, top right, in the redesigned hero: "Sign In" and "Open Dashboard". */
export function LandingHeaderActions() {
  const home = useHome();
  return (
    <>
      {!home && <Link className="lp-nav-signin" href="/login"><span>Sign In</span></Link>}
      <Link className="lph-dash" href={home || '/signup'}>
        {home ? 'Dashboard' : 'Get started'} <ArrowRight />
      </Link>
    </>
  );
}

/** The redesigned hero's primary button. */
export function LandingHeroCta() {
  const home = useHome();
  return (
    <Link className="lph-btn" href={home || '/signup'}>
      {home ? 'Open your dashboard' : 'Create your wedding'} <ArrowRight />
    </Link>
  );
}

/** Footer link, where "Sign in" sat next to the legal pages. */
export function FooterSessionLink() {
  const home = useHome();
  return home
    ? <Link className="lp-navlink" href={home}>Dashboard</Link>
    : <Link className="lp-navlink" href="/login">Sign in</Link>;
}
