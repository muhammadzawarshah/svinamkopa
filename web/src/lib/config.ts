// Central place for backend URLs. Change NEXT_PUBLIC_API_URL in .env.local to
// point the website at a different API host — every fetch uses these.

/** Base URL of the NestJS API, e.g. http://localhost:4000/api */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

/** API host without the trailing `/api`, used to build media/file URLs. */
export const MEDIA_BASE = API_URL.replace(/\/api$/, '');

/** Where a browser remembers which workspace it is currently viewing. */
const TENANT_STORAGE_KEY = 'wedding-tenant';

/**
 * Which customer's site this request is for.
 *
 * A customer's own deployment sets NEXT_PUBLIC_TENANT and never thinks about
 * this again. The `?tenant=` override exists so an owner can open their site
 * from the product dashboard (and so we can look at one) without a separate
 * deployment; it is remembered per browser once used.
 *
 * Returning `undefined` is fine and is the normal case for the original
 * single-site deployment — the API then resolves the default workspace.
 */
export function tenantSlug(): string | undefined {
  const configured = process.env.NEXT_PUBLIC_TENANT?.trim();
  if (configured) return configured;
  if (typeof window === 'undefined') return undefined;
  const fromUrl = new URLSearchParams(window.location.search).get('tenant')?.trim();
  if (fromUrl) {
    localStorage.setItem(TENANT_STORAGE_KEY, fromUrl);
    return fromUrl;
  }
  return localStorage.getItem(TENANT_STORAGE_KEY) ?? undefined;
}

/** Spread into any fetch to the API so it resolves the right workspace. */
export function tenantHeaders(explicitSlug?: string): Record<string, string> {
  const slug = explicitSlug?.trim() || tenantSlug();
  return slug ? { 'X-Tenant': slug } : {};
}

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
  if (url.startsWith('/live-stream/')) return url; // proxied by Next (next.config.mjs)
  return `${MEDIA_BASE}${url}`;
}

/**
 * Whether next/image can resize this source: files shipped in /public are
 * served by Next itself. Uploads (already WebP derivatives, proxied or on the
 * API host) and other absolute URLs are rendered as-is.
 */
export function isLocalAsset(src: string): boolean {
  return src.startsWith('/') && !src.startsWith('//') && !src.startsWith('/uploads/');
}

export type ImageVariantWidth = 400 | 800 | 1600;

/** Video posters are deterministic files generated next to each uploaded
 * video. Original, legacy optimized, and versioned delivery URLs all resolve
 * to the same lightweight WebP poster. */
export function resolveVideoPoster(url: string | undefined | null): string {
  const mediaUrl = resolveMedia(url);
  if (!mediaUrl) return '';
  if (/-(?:optimized|delivery-v\d+)\.mp4(?=([?#]|$))/i.test(mediaUrl)) {
    return mediaUrl.replace(/-(?:optimized|delivery-v\d+)\.mp4(?=([?#]|$))/i, '-poster.webp');
  }
  return mediaUrl.replace(/\.[^./?#]+(?=([?#]|$))/, '-poster.webp');
}

/**
 * Uploaded photos already have deterministic WebP derivatives beside the
 * original file. The database may point either at the original or at the
 * promoted 1600px derivative, so normalise both shapes without another API
 * request or schema field.
 */
export function resolveImageVariant(url: string | undefined | null, width: ImageVariantWidth): string {
  const mediaUrl = resolveMedia(url);
  if (!mediaUrl) return '';

  const derivativePattern = /-(?:400|800|1600)\.webp(?=([?#]|$))/i;
  if (derivativePattern.test(mediaUrl)) {
    return mediaUrl.replace(derivativePattern, `-${width}.webp`);
  }

  return mediaUrl.replace(/\.[^./?#]+(?=([?#]|$))/, `-${width}.webp`);
}
