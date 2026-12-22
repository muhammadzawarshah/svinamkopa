'use client';

import { createContext, useContext, useMemo, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { IPhoneInstallGuide } from '@/components/IPhoneInstallGuide';
import { AppleIcon } from '@/components/SiteHeader';
import { useLang, writeSiteLangCookies } from '@/components/LanguageProvider';
import { LANGS, type Lang } from '@/lib/i18n';
import { PLAY_STORE_URL } from '@/lib/store-links';
import { applyLandingOverrides, LANDING_COPY, LANDING_DEFAULT_LANG, type LandingCopy } from '@/lib/landing-i18n';


const Ctx = createContext<{ lang: Lang; copy: LandingCopy }>({ lang: LANDING_DEFAULT_LANG, copy: LANDING_COPY[LANDING_DEFAULT_LANG] });

/**
 * The landing page's language, read from its own cookie on the server, and
 * the super admin's text changes for that language (plain strings, so they
 * can cross from the server page to these client components).
 */
export function LandingLangProvider({ lang, overrides, children }: { lang: Lang; overrides?: Record<string, string>; children: ReactNode }) {
  const copy = useMemo(() => applyLandingOverrides(LANDING_COPY[lang], overrides), [lang, overrides]);
  const value = useMemo(() => ({ lang, copy }), [lang, copy]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLandingLang(): Lang {
  return useContext(Ctx).lang;
}

export function useLandingCopy(): LandingCopy {
  return useContext(Ctx).copy;
}

const NAMES: Record<Lang, string> = { en: 'English', lv: 'Latviešu' };

/** LV / EN switch in the landing header. Syncs across the entire website. */
export function LandingLangToggle() {
  const lang = useLandingLang();
  const { setLang: setGlobalLang } = useLang();
  const copy = useLandingCopy();
  const router = useRouter();
  const [switching, startTransition] = useTransition();
  // Latvian first: it is the page's default.
  const order = [...LANGS].sort((a) => (a === 'lv' ? -1 : 1));

  function choose(next: Lang) {
    if (next === lang) return;
    writeSiteLangCookies(next);
    setGlobalLang(next);
    startTransition(() => router.refresh());
  }

  return (
    <div className="lph-lang notranslate" role="group" aria-label={copy.nav.language} data-no-translate="true"
      translate="no">
      {order.map((code) => (
        <button
          key={code}
          type="button"
          aria-pressed={code === lang}
          aria-label={NAMES[code]}
          title={NAMES[code]}
          disabled={switching}
          onClick={() => choose(code)}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

/** The four-colour Google Play mark. */
function PlayMark() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path fill="#00A0FF" d="M3.6 1.8c-.3.3-.5.8-.5 1.4v17.6c0 .6.2 1.1.5 1.4l.1.1 9.9-9.9v-.2L3.7 1.7l-.1.1z" />
      <path fill="#FFCE00" d="M16.9 15.6l-3.3-3.3v-.2l3.3-3.3.1.1 3.9 2.2c1.1.6 1.1 1.7 0 2.3l-3.9 2.2h-.1z" />
      <path fill="#FF3A44" d="M17 15.5 13.6 12 3.6 22.2c.4.4 1 .4 1.7 0L17 15.5z" />
      <path fill="#00D26A" d="M17 8.5 5.3 1.8c-.7-.4-1.3-.3-1.7.1L13.6 12 17 8.5z" />
    </svg>
  );
}

/** iPhone install guide and Google Play link, as small round icons. */
export function LandingStoreButtons() {
  const { store } = useLandingCopy();
  const lang = useLandingLang();
  const [installOpen, setInstallOpen] = useState(false);
  const apple = `${store.downloadOn} ${store.appStore}`;
  const play = `${store.getItOn} ${store.googlePlay}`;
  return (
    <div className="lph-stores">
      <button type="button" className="lph-store" aria-label={apple} title={apple} aria-haspopup="dialog" onClick={() => setInstallOpen(true)}>
        <AppleIcon />
      </button>
      <a className="lph-store" href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer" aria-label={play} title={play}>
        <PlayMark />
      </a>
      <IPhoneInstallGuide open={installOpen} onClose={() => setInstallOpen(false)} lang={lang} />
    </div>
  );
}
