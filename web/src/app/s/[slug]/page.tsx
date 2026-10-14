import { redirect } from 'next/navigation';

/**
 * Every wedding's own address: `/s/<slug>`.
 *
 * A shareable per-wedding link is what an organiser actually hands a couple,
 * and it is far friendlier than asking guests to keep a `?tenant=` query
 * string on the end of every URL they pass around. The redirect carries that
 * parameter through, which is what pins the browser to the workspace.
 *
 * Done on the server so the guest never sees a loading screen, and so the link
 * works before any JavaScript has run. Which page it opens depends on what the
 * wedding bought: a memories-only wedding has no website to show, and sending
 * its guests to an empty one would look broken.
 *
 * `/` is deliberately not the landing spot — it redirects to the product's
 * pricing page, which is the last thing a wedding guest should see.
 */
const API_URL =
  process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

export default async function WeddingSiteEntry({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = `?tenant=${encodeURIComponent(slug)}`;

  let features: string[] = [];
  let missing = false;
  try {
    const response = await fetch(`${API_URL}/site/lookup/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    });
    // A definite "no such wedding" — a typo, or a site that has been taken
    // down. Say so, rather than sending the guest into a wedding.
    if (response.status === 404) missing = true;
    else if (response.ok) features = ((await response.json()) as { features?: string[] }).features ?? [];
  } catch {
    // Could not reach the API at all. That is a passing failure rather than a
    // dead link, so carry on: the site renders its own error state, and a
    // valid link is not broken by one bad moment.
  }

  if (missing) {
    return (
      <main style={{ padding: '80px 24px', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
        <h1 style={{ fontSize: 26, margin: '0 0 10px' }}>This wedding link is not active</h1>
        <p style={{ margin: 0, color: '#666', fontSize: 15, lineHeight: 1.6 }}>
          Check the link you were given, or ask the couple or their organiser for a new one.
        </p>
      </main>
    );
  }

  // `redirect()` throws to unwind, so it must sit outside the try above.
  redirect(features.length && !features.includes('website') ? `/memories${tenant}` : `/website${tenant}`);
}
