'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { platformHomePath, subscribeToPlatformSession } from '@/lib/platform-session';
import { useLandingCopy } from './LandingLang';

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
  const { cta } = useLandingCopy();
  return home
    ? <Link className="lp-btn" href={home}>{cta.openYourDashboard} <ArrowRight /></Link>
    : <Link className="lp-btn" href="/signup">{cta.startFree} <ArrowRight /></Link>;
}

/** Header, top right: one button, which signs in first when nobody is. */
export function LandingHeaderActions() {
  const home = useHome();
  const { nav } = useLandingCopy();
  return (
    <>
      <Link className="lph-dash" href={home || '/login'}>
        {nav.openDashboard} <ArrowRight />
      </Link>
    </>
  );
}

/** The redesigned hero's primary button. */
export function LandingHeroCta({ className = 'lph-btn' }: { className?: string }) {
  const home = useHome();
  const { cta } = useLandingCopy();
  return (
    <Link className={className} href={home || '/login'}>
      {cta.openYourDashboard} <ArrowRight />
    </Link>
  );
}

/** Footer link, where "Sign in" sat next to the legal pages. */
export function FooterSessionLink() {
  const home = useHome();
  const { cta } = useLandingCopy();
  return home
    ? <Link className="lp-navlink" href={home}>{cta.dashboard}</Link>
    : <Link className="lp-navlink" href="/login">{cta.signIn}</Link>;
}
