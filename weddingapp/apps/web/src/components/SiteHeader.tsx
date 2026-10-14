'use client';

import Link from 'next/link';
import { Menu, Plane, X } from 'lucide-react';
import { useState } from 'react';

// ─── App download links — replace with the real store URLs ───────────────────
const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.aijaabhi.wedding';
const APP_STORE_URL = 'https://apps.apple.com/app/id000000000';
// ─────────────────────────────────────────────────────────────────────────────

const links = [
  ['Itinerary', '#itinerary'],
  ['Live', '#live'],
  ['Gallery', '#gallery'],
  ['Family', '#family'],
  ['Location', '#location'],
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  return (
    <header className="site-header">
      <Link className="brand" href="/"><Plane size={20} /><span>A & A</span></Link>
      <nav className={open ? 'nav open' : 'nav'}>
        {links.map(([label, href]) => <a key={href} href={href} onClick={() => setOpen(false)}>{label}</a>)}
        <Link className="admin-link" href="/admin">Admin</Link>
        <div className="header-stores">
          <a className="store-badge" href={PLAY_STORE_URL} target="_blank" rel="noreferrer">
            <GooglePlayIcon />
            <span><small>Get it on</small><strong>Google Play</strong></span>
          </a>
          <a className="store-badge" href={APP_STORE_URL} target="_blank" rel="noreferrer">
            <AppleIcon />
            <span><small>Download on the</small><strong>App Store</strong></span>
          </a>
        </div>
      </nav>
      <button className="icon-button menu-button" aria-label="Toggle menu" onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
    </header>
  );
}

function GooglePlayIcon() {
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

function AppleIcon() {
  return (
    <svg viewBox="0 0 384 512" width="14" height="17" fill="currentColor" aria-hidden="true">
      <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
    </svg>
  );
}
