/**
 * The photograph beside the auth forms.
 *
 * The platform owner can replace it from their console, exactly like the
 * marketing page's images; whatever they have not replaced falls back to the
 * file this app ships with. A failed lookup falls back the same way — nobody
 * should be unable to sign in because an image lookup was slow.
 */
const API_URL =
  process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

export async function authPhoto(): Promise<string> {
  try {
    const response = await fetch(`${API_URL}/platform/marketing/images`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(1500),
    });
    if (response.ok) {
      const overrides = (await response.json()) as Record<string, string>;
      if (overrides.auth) return overrides.auth;
    }
  } catch {
    // Fall through to the shipped image.
  }
  return '/marketing/landing/hero-sage-hd.webp';
}
