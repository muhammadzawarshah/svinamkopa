'use client';

import { useLang } from '@/components/LanguageProvider';
import { LANGS, type Lang } from '@/lib/i18n';

const A11Y: Record<Lang, string> = { en: 'English', lv: 'Latviešu' };

/** Compact flag switch (UK / Latvia) shown in the header. */
export function LangToggle() {
  const { lang, setLang, switching } = useLang();
  return (
    <div className="lang-toggle" role="group" aria-label="Language">
      {LANGS.map((code) => (
        <button
          key={code}
          type="button"
          className={code === lang ? 'active' : undefined}
          aria-label={A11Y[code]}
          aria-pressed={code === lang}
          title={A11Y[code]}
          disabled={switching}
          onClick={() => setLang(code)}
        >
          {code === 'en' ? <UkFlag /> : <LatviaFlag />}
        </button>
      ))}
    </div>
  );
}

/** Union Jack (compact, standard construction). */
export function UkFlag() {
  return (
    <svg viewBox="0 0 60 30" width="26" height="18" aria-hidden="true" className="flag">
      <clipPath id="uk-s"><path d="M0,0 v30 h60 v-30 z" /></clipPath>
      <clipPath id="uk-t"><path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" /></clipPath>
      <g clipPath="url(#uk-s)">
        <path d="M0,0 v30 h60 v-30 z" fill="#012169" />
        <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
        <path d="M0,0 L60,30 M60,0 L0,30" clipPath="url(#uk-t)" stroke="#C8102E" strokeWidth="4" />
        <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
        <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
      </g>
    </svg>
  );
}

/** Flag of Latvia — carmine / white / carmine (2:1:2). */
export function LatviaFlag() {
  return (
    <svg viewBox="0 0 60 30" width="26" height="18" aria-hidden="true" className="flag">
      <rect width="60" height="30" fill="#9E3039" />
      <rect y="12" width="60" height="6" fill="#fff" />
    </svg>
  );
}
