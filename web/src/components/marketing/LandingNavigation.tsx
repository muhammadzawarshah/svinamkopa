'use client';

import { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useDrawer } from '@/lib/use-drawer';
import { useLandingCopy } from './LandingLang';

const links = [
  { href: '#home', key: 'home' },
  { href: '#story', key: 'story' },
  { href: '#packages', key: 'packages' },
  { href: '#gallery', key: 'gallery' },
  { href: '#how', key: 'how' },
  { href: '#faq', key: 'faq' },
] as const;

/**
 * The landing page's section links. `base` is '' on the landing page itself;
 * other pages (e.g. /story) pass '/' so the links lead back to its sections,
 * and nothing is marked current because none of those sections are on screen.
 */
export function LandingNavigation({ base = '' }: { base?: string }) {
  const { nav } = useLandingCopy();
  const [open, setOpen] = useState(false);
  const [activeHref, setActiveHref] = useState(base ? '' : '#home');
  const navigationIntent = useRef<{ href: string; until: number } | null>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLElement>(null);


  useEffect(() => {
    if (base) return;
    const sections = links.flatMap((link) => {
      const section = document.getElementById(link.href.slice(1));
      return section ? [{ href: link.href, section }] : [];
    });
    const header = document.querySelector('.lph-header');
    let frame = 0;
    const update = () => {
      frame = 0;
      const headerBottom = header?.getBoundingClientRect().bottom ?? 0;
      const marker = headerBottom + Math.min(120, window.innerHeight * 0.18);
      const intent = navigationIntent.current;
      if (intent && performance.now() < intent.until) {
        const destination = sections.find(({ href }) => href === intent.href);
        const box = destination?.section.getBoundingClientRect();
        if (box && (box.top > marker || box.bottom <= headerBottom)) {
          setActiveHref(intent.href);
          return;
        }
      }
      navigationIntent.current = null;
      const current = sections.find(({ section }) => {
        const box = section.getBoundingClientRect();
        return box.top <= marker && box.bottom > marker;
      });
      setActiveHref(current?.href ?? (window.scrollY < 100 ? '#home' : ''));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const onHashChange = () => {
      if (navigationIntent.current?.href !== window.location.hash) navigationIntent.current = null;
      schedule();
    };
    const interruptNavigation = () => {
      navigationIntent.current = null;
      schedule();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) {
        interruptNavigation();
      }
    };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('wheel', interruptNavigation, { passive: true });
    window.addEventListener('touchstart', interruptNavigation, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    const resize = new ResizeObserver(schedule);
    const page = document.querySelector('.lp');
    if (page) resize.observe(page);
    schedule();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('wheel', interruptNavigation);
      window.removeEventListener('touchstart', interruptNavigation);
      window.removeEventListener('keydown', onKeyDown);
      resize.disconnect();
    };
  }, [base]);

  // Below 1140px the links are a drawer from the left; focus moves into it on open.
  useDrawer(open, () => setOpen(false), '(min-width: 1141px)');
  useEffect(() => {
    if (open) drawer.current?.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true });
  }, [open]);

  return (
    <div className="lph-navigation">
      <button
        ref={toggle}
        type="button"
        className="lph-menu-toggle"
        aria-expanded={open}
        aria-controls="landing-navigation"
        aria-label={open ? nav.close : nav.open}
        onClick={() => setOpen(!open)}
      >
        <Menu aria-hidden="true" />
      </button>
      <div className="lph-scrim" data-open={open} aria-hidden="true" onClick={() => setOpen(false)} />
      <nav ref={drawer} id="landing-navigation" className="lph-nav" aria-label={nav.sections} data-open={open}>
        <div className="lph-drawer-head">
          <span>{nav.sections}</span>
          <button type="button" className="lph-drawer-close" aria-label={nav.close} onClick={() => { setOpen(false); toggle.current?.focus(); }}>
            <X aria-hidden="true" />
          </button>
        </div>
        {links.map((item) => (
          <a
             key={item.href}
             className="lp-nav-link"
             href={`${base}${item.href}`}
             aria-current={activeHref === item.href ? 'location' : undefined}
             onClick={(event) => {
               if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
               if (base) { setOpen(false); return; }
               navigationIntent.current = { href: item.href, until: performance.now() + 1600 };
               setActiveHref(item.href);
               setOpen(false);
             }}
           >
            <span>{nav[item.key]}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}
