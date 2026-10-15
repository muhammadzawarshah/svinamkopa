'use client';

import { useSyncExternalStore, type ReactNode } from 'react';

function subscribeToScroll(onChange: () => void) {
  window.addEventListener('scroll', onChange, { passive: true });
  return () => window.removeEventListener('scroll', onChange);
}

function hasScrolled() {
  return window.scrollY > 0;
}

function serverSnapshot() {
  return false;
}

export function LandingHeader({ children }: { children: ReactNode }) {
  const scrolled = useSyncExternalStore(subscribeToScroll, hasScrolled, serverSnapshot);

  return (
    <header className="lph-header" data-scrolled={scrolled}>
      {children}
    </header>
  );
}
