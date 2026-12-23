/**
 * Dates in the platform consoles follow the site language (LV / EN), not the
 * browser's locale, so every table shows the same format. The active language
 * is on <html lang>, set by the server and kept in step by LanguageProvider.
 */
export function uiLocale(): string {
  if (typeof document === 'undefined') return 'en-GB';
  return document.documentElement.lang === 'lv' ? 'lv-LV' : 'en-GB';
}

/** "23 Dec 2026" / "2026. gada 23. dec." */
export function formatDate(value: string | number | Date): string {
  return new Date(value).toLocaleDateString(uiLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "23 Dec 2026, 14:05" / "2026. gada 23. dec. 14:05" */
export function formatDateTime(value: string | number | Date): string {
  return new Date(value).toLocaleString(uiLocale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
