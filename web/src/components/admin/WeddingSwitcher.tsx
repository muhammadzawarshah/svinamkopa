'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, ChevronDown, Heart } from 'lucide-react';
import { tenantSlug } from '@/lib/config';
import { platformApi, type Wedding } from '@/lib/platform-api';
import { isOrganizer, readPlatformUser } from '@/lib/platform-session';
import { forgetSiteSessionAttempt } from '@/lib/site-session';
import { clearAdminSignedOut, clearSuperAdminSession } from '@/lib/super-admin-session';

/**
 * Which wedding this setup screen is editing, and a way to move to another
 * one without going back to the organiser console first.
 *
 * Only organisers see it: a couple has one workspace and nothing to switch
 * between. The list is the same one their console shows, from the same
 * endpoint, so it can never offer a wedding they may not open.
 */
export function WeddingSwitcher() {
  const [weddings, setWeddings] = useState<Wedding[]>([]);
  const [current, setCurrent] = useState('');
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Reading the session is a browser-only thing, so it cannot be part of
    // render — and a couple must not be asked for an organiser's wedding list.
    if (!isOrganizer(readPlatformUser())) return;
    let cancelled = false;
    void platformApi
      .weddings()
      .then((list) => {
        if (cancelled) return;
        setWeddings(list);
        setCurrent(tenantSlug() ?? '');
      })
      .catch(() => {
        // A switcher that cannot load is simply not shown.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  /**
   * A full page load, not a client navigation: the workspace is read once per
   * load (by the tenant helper, the gate's cookie and the site session), so
   * swapping it under a live page would leave three of them disagreeing.
   */
  function switchTo(slug: string) {
    if (slug === current) {
      setOpen(false);
      return;
    }
    // The session in hand belongs to the wedding being left. Dropping it lets
    // the next page mint one for the wedding being opened.
    clearSuperAdminSession();
    clearAdminSignedOut();
    forgetSiteSessionAttempt();
    window.location.assign(`/admin?tenant=${encodeURIComponent(slug)}`);
  }

  // Shown from the first wedding, not the second: an organiser works across
  // several clients' sites and the one thing they must never be unsure of is
  // which one they are editing. With one wedding it is that label, plus the
  // way to add another.
  if (!weddings.length) return null;

  const active = weddings.find((wedding) => wedding.slug === current);

  return (
    <div className="wedding-switcher" ref={box}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="listbox">
        <Heart size={14} />
        <span>{active?.name ?? 'Choose a wedding'}</span>
        <ChevronDown size={15} className={open ? 'flip' : undefined} />
      </button>
      {open && (
        <div className="wedding-switcher-menu" role="listbox">
          {weddings.map((wedding) => (
            <button
              key={wedding.id}
              type="button"
              role="option"
              aria-selected={wedding.slug === current}
              onClick={() => switchTo(wedding.slug)}
            >
              <span>
                <strong>{wedding.name}</strong>
                <small>{wedding.client?.email ?? wedding.clientEmail ?? wedding.slug}</small>
              </span>
              {wedding.slug === current && <Check size={15} />}
            </button>
          ))}
          <Link className="wedding-switcher-all" href="/organizer">
            <span>All weddings</span>
            <ArrowUpRight size={14} />
          </Link>
        </div>
      )}
    </div>
  );
}
