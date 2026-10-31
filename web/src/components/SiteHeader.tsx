'use client';

import Image from 'next/image';
import { WeddingLogo, useWeddingBranding } from '@/components/brand/WeddingLogo';
import Link from 'next/link';
import { Download, Menu, Smartphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MEDIA_BASE, resolveMedia } from '@/lib/config';
import { useLang } from '@/components/LanguageProvider';
import { SiteHomeLink } from '@/components/SiteHomeLink';
import { LangToggle } from '@/components/LangToggle';
import { useDrawer } from '@/lib/use-drawer';

// Direct Android download served from our own server (see /uploads on the API).
const APK_URL = `${MEDIA_BASE}/uploads/wedding-app.apk`;

const links = [
  ['nav.itinerary', '#itinerary'],
  ['nav.live', '#live'],
  ['nav.gallery', '#gallery'],
  ['nav.family', '#family'],
  ['nav.location', '#location'],
];

export function SiteHeader() {
  const { t } = useLang();
  const { organizationName, organizationLogo } = useWeddingBranding();
  const [open, setOpen] = useState(false);
  const [store, setStore] = useState<null | 'play' | 'apple'>(null);

  // On phones, tablets and small laptops the nav is a drawer from the left —
  // the full row (links, language, both store badges) needs about 1400px.
  useDrawer(open, () => setOpen(false), '(min-width: 1401px)');

  useEffect(() => {
    if (!store) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setStore(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store]);

  return (
    <header className="site-header">
      <div className="site-header-branding">
        {/* Main website logo and name — ALWAYS at its original place */}
        <SiteHomeLink className="brand">
          <WeddingLogo className="site-brand-logo" size={54} alt="Svinamkopa" />
          <span className="site-brand-title">Svinamkopa</span>
        </SiteHomeLink>

        {/* Organization Name & Logo adjusted together cleanly */}
        {organizationName && (
          <div className="site-org-block" title={`Organized by ${organizationName}`}>
            <span className="site-org-divider" aria-hidden="true" />
            {organizationLogo && (
              <span className="site-org-logo-wrap">
                <Image
                  src={resolveMedia(organizationLogo)}
                  alt={organizationName}
                  width={38}
                  height={38}
                  className="site-org-logo"
                  unoptimized
                />
              </span>
            )}
            <div className="site-org-text">
              <strong className="site-org-name">{organizationName}</strong>
              <small className="site-org-sub">{t('nav.organizedBy') || 'Organized by'}</small>
            </div>
          </div>
        )}
      </div>

      <div className={open ? 'nav-scrim open' : 'nav-scrim'} aria-hidden="true" onClick={() => setOpen(false)} />
      <nav id="site-navigation" className={open ? 'nav open' : 'nav'}>
        <div className="nav-drawer-head">
          <WeddingLogo className="site-brand-logo" size={40} alt="" />
          <button type="button" className="nav-drawer-close" aria-label="Close menu" onClick={() => setOpen(false)}><X size={18} /></button>
        </div>
        {links.map(([label, href]) => <a key={href} href={href} onClick={() => setOpen(false)}>{t(label)}</a>)}
        <Link href="/memories" onClick={() => setOpen(false)}>{t('nav.memories')}</Link>
        <LangToggle />
        <div className="header-stores">
          <button type="button" className="store-badge" onClick={() => { setStore('play'); setOpen(false); }}>
            <GooglePlayIcon />
            <span><small>{t('store.getItOn')}</small><strong>{t('store.googlePlay')}</strong></span>
          </button>
          <button type="button" className="store-badge" onClick={() => { setStore('apple'); setOpen(false); }}>
            <AppleIcon />
            <span><small>{t('store.downloadOn')}</small><strong>{t('store.appStore')}</strong></span>
          </button>
        </div>
      </nav>
      <button type="button" className="icon-button menu-button" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="site-navigation" onClick={() => setOpen(!open)}><Menu /></button>

      {store && (
        <div className="store-modal" role="dialog" aria-modal="true" aria-label="Get the app" onClick={() => setStore(null)}>
          <div className="store-modal-card" onClick={(event) => event.stopPropagation()}>
            <button className="store-modal-close" aria-label="Close" onClick={() => setStore(null)}><X size={18} /></button>
            <span className="store-modal-badge">{store === 'play' ? <GooglePlayIcon /> : <AppleIcon />}</span>
            {store === 'play' ? (
              <>
                <h3>{t('store.playSoonTitle')}</h3>
                <p>{t('store.playSoonBody')}</p>
                <a className="store-download" href={APK_URL} download="Aija-Abhi-Wedding.apk">
                  <Download size={18} />{t('store.download')}
                </a>
                <small className="store-modal-hint">
                  <Smartphone size={12} /> {t('store.playHint')}
                </small>
              </>
            ) : (
              <>
                <h3>{t('store.appleSoonTitle')}</h3>
                <p>{t('store.appleSoonBody')}</p>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

export function GooglePlayIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
      <defs>
        <linearGradient id="gplay" x1="2" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#00D2FF" />
          <stop offset=".35" stopColor="#00F076" />
          <stop offset=".7" stopColor="#FFCE00" />
          <stop offset="1" stopColor="#FF3A44" />
        </linearGradient>
      </defs>
      <path fill="url(#gplay)" d="M3 2.4 3 21.6 20 12 Z" />
    </svg>
  );
}

export function AppleIcon() {
  return (
    <svg viewBox="0 0 384 512" width="14" height="17" fill="currentColor" aria-hidden="true">
      <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
    </svg>
  );
}
