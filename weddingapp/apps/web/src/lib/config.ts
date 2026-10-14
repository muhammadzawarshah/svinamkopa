// Central place for backend URLs. Change NEXT_PUBLIC_API_URL in .env.local to
// point the website at a different API host — every fetch uses these.

/** Base URL of the NestJS API, e.g. http://localhost:4000/api */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

/** API host without the trailing `/api`, used to build media/file URLs. */
export const MEDIA_BASE = API_URL.replace(/\/api$/, '');

/**
 * Turns a stored media path into a full URL the browser can load.
 * - Absolute URLs (http...) are returned as-is.
 * - Paths starting with `/images/...` are bundled web assets (served by Next).
 * - Anything else (e.g. `/uploads/abc.jpg`) is served by the API host.
 */
export function resolveMedia(url: string | undefined | null): string {
  if (!url) return '';
  if (url.startsWith('http')) return url;
  if (url.startsWith('/images/')) return url;
  return `${MEDIA_BASE}${url}`;
}
