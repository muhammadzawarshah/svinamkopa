import type { LandingOverrides } from './landing-i18n';

const API_URL = process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

/**
 * The super admin's landing page text changes, for server pages. Cached for
 * 30 seconds and capped at 1.5s: a slow or failing API leaves the page with
 * its shipped text instead of stalling it.
 */
export async function loadLandingOverrides(): Promise<LandingOverrides> {
  try {
    const response = await fetch(`${API_URL}/platform/landing-copy`, {
      next: { revalidate: 30, tags: ['landing-copy'] },
      signal: AbortSignal.timeout(1500),
    });
    if (!response.ok) return { en: {}, lv: {} };
    const data = (await response.json()) as Partial<LandingOverrides>;
    return { en: data?.en ?? {}, lv: data?.lv ?? {} };
  } catch {
    return { en: {}, lv: {} };
  }
}
