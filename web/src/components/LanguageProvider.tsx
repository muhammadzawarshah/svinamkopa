'use client';

import { createContext, useContext, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { LANG_COOKIE, t as translate, type Lang } from '@/lib/i18n';

type LangContext = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  switching: boolean;
  t: (key: string) => string;
};

const Ctx = createContext<LangContext>({
  lang: 'en',
  setLang: () => {},
  switching: false,
  t: (key) => key,
});

/**
 * Holds the active language for client components. Switching writes the cookie
 * and refreshes the server components so the couple's content is re-fetched in
 * the new language too.
 */
export function LanguageProvider({ initial, children }: { initial: Lang; children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initial);
  const router = useRouter();
  const [switching, startTransition] = useTransition();

  function setLang(next: Lang) {
    if (next === lang) return;
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    setLangState(next);
    startTransition(() => router.refresh());
  }

  return (
    <Ctx.Provider value={{ lang, setLang, switching, t: (key) => translate(lang, key) }}>
      {children}
    </Ctx.Provider>
  );
}

export const useLang = () => useContext(Ctx);
