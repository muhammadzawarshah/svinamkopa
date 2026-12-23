import { LANG_COOKIE, isLang, type Lang } from './i18n';
import { LANDING_DEFAULT_LANG, LANDING_LANG_COOKIE } from './landing-i18n';

type CookieReader = { get(name: string): { value: string } | undefined };

/**
 * The page language on the server, chosen exactly as the root layout chooses
 * <html lang>: the site cookie, then the landing page's cookie, then the site
 * default. Pages that picked their own default used to render English text
 * inside a Latvian page for every first-time visitor.
 */
export function langFromCookies(store: CookieReader): Lang {
  const value = store.get(LANG_COOKIE)?.value ?? store.get(LANDING_LANG_COOKIE)?.value;
  return isLang(value) ? value : LANDING_DEFAULT_LANG;
}
