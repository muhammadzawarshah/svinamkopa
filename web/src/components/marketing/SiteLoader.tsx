'use client';

import Image from 'next/image';
import { useEffect, useState, type CSSProperties } from 'react';
import '@/styles/site-loader.css';

const NAME = 'Svinamkopa';
const SEEN_KEY = 'svk-loader-seen';
/** Shortest time on screen, counted from the start of the page load. */
const MIN_FIRST_VISIT = 1800;
const MIN_REPEAT_VISIT = 400;
/** Never hold the page longer than this, even if an image is still loading. */
const MAX_WAIT = 4500;
const LEAVE_MS = 700;

const PETALS = [
  { x: '12%', d: '0s', dur: '7s' },
  { x: '28%', d: '1.6s', dur: '8.5s' },
  { x: '46%', d: '.6s', dur: '7.5s' },
  { x: '63%', d: '2.2s', dur: '9s' },
  { x: '79%', d: '1s', dur: '8s' },
  { x: '91%', d: '2.8s', dur: '7.2s' },
];

function Sprig({ side }: { side: 'left' | 'right' }) {
  return (
    <svg className={`site-loader-sprig site-loader-sprig-${side}`} viewBox="0 0 180 300" fill="none" aria-hidden="true">
      <path className="site-loader-stem" pathLength={1} d="M25 294C48 221 65 144 144 16M65 185L19 133M89 128L157 92M115 69L87 21" stroke="currentColor" strokeWidth="2" />
      <g className="site-loader-leaves" fill="currentColor" fillOpacity=".22" stroke="currentColor" strokeWidth="1">
        <path d="M43 242C-1 232 0 202 2 190C33 198 45 214 43 242Z" />
        <path d="M50 218C88 222 108 193 111 179C77 179 57 191 50 218Z" />
        <path d="M65 185C29 180 15 151 19 133C48 140 65 160 65 185Z" />
        <path d="M77 151C105 162 138 138 144 117C112 115 89 131 77 151Z" />
        <path d="M96 113C62 103 52 72 57 58C84 70 97 88 96 113Z" />
        <path d="M106 88C135 99 158 79 170 55C135 53 117 65 106 88Z" />
        <path d="M123 51C102 51 86 38 87 21C108 24 120 35 123 51Z" />
        <path d="M135 31C129 8 147 1 157 2C162 17 148 29 135 31Z" />
      </g>
    </svg>
  );
}

/**
 * The opening splash for the landing page. It is server-rendered, so it covers
 * the page from the first paint, and leaves once the page has loaded. A CSS
 * fallback in site-loader.css hides it even if this script never runs.
 */
export function SiteLoader({ label }: { label: string }) {
  const [phase, setPhase] = useState<'show' | 'leaving' | 'gone'>('show');

  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem(SEEN_KEY) === '1';
      sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      // Storage blocked: treat it as a first visit.
    }
    const minimum = seen ? MIN_REPEAT_VISIT : MIN_FIRST_VISIT;
    const timers: number[] = [];
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      // performance.now() counts from the start of navigation, so time already
      // spent loading counts towards the minimum.
      timers.push(window.setTimeout(() => {
        setPhase('leaving');
        timers.push(window.setTimeout(() => setPhase('gone'), LEAVE_MS));
      }, Math.max(0, minimum - performance.now())));
    };
    if (document.readyState === 'complete') finish();
    else window.addEventListener('load', finish, { once: true });
    timers.push(window.setTimeout(finish, MAX_WAIT));
    return () => {
      window.removeEventListener('load', finish);
      timers.forEach(window.clearTimeout);
    };
  }, []);

  if (phase === 'gone') return null;
  return (
    <div className="site-loader" data-leaving={phase === 'leaving'} role="status" aria-live="polite" aria-hidden={phase === 'leaving'}>
      <span className="site-loader-sr">{label}</span>
      {PETALS.map(({ x, d, dur }) => (
        <span key={x} className="site-loader-petal" aria-hidden="true" style={{ '--x': x, '--d': d, '--dur': dur } as CSSProperties} />
      ))}
      <div className="site-loader-stage" aria-hidden="true">
        <svg className="site-loader-ring" viewBox="0 0 200 200">
          <circle className="site-loader-orbit" cx="100" cy="100" r="98" />
          <circle className="site-loader-draw" cx="100" cy="100" r="90" pathLength={1} />
          <g className="site-loader-spark"><circle cx="100" cy="10" r="3" /></g>
        </svg>
        <Sprig side="left" />
        <Sprig side="right" />
        <span className="site-loader-badge">
          <Image src="/brand/svinamkopa-logo.jpeg" alt="" width={200} height={200} sizes="140px" priority />
        </span>
      </div>
      <p className="site-loader-name" aria-hidden="true">
        {NAME.split('').map((letter, i) => <span key={i} style={{ '--i': i } as CSSProperties}>{letter}</span>)}
      </p>
      <span className="site-loader-line" aria-hidden="true" />
    </div>
  );
}
