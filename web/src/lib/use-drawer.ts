'use client';

import { useEffect, useRef } from 'react';

/**
 * Behaviour shared by every navigation drawer that slides in from the left on
 * small screens: while `open`, Escape closes it, the page behind stops
 * scrolling, and widening the window to `desktopQuery` (where the links sit
 * inline again) closes it.
 */
export function useDrawer(open: boolean, close: () => void, desktopQuery: string) {
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    if (!open) return;
    const onClose = () => closeRef.current();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const desktop = window.matchMedia(desktopQuery);
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    desktop.addEventListener('change', onClose);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
      desktop.removeEventListener('change', onClose);
    };
  }, [open, desktopQuery]);
}
