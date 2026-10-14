'use client';

import { useEffect, useState } from 'react';
import { API_URL, tenantHeaders, tenantSlug } from './config';

/**
 * Where "back to the wedding site" actually goes.
 *
 * `/` is the product's front door and redirects to the pricing page. Every
 * in-site link that pointed there — the site header, the memories rail, the
 * legal pages, and the admin sidebar — was quietly walking the couple, their
 * organiser and their guests out of the wedding and onto a marketing page
 * whose header says "Sign in". Signed-in owners read that as having been
 * signed out, and signed in a second time.
 */

/** The wedding's own front page, for everyone whose package includes it. */
const DEFAULT_HOME = '/website';

let cached: Promise<string> | null = null;

/** Keeps the workspace on the link, the way the dashboard's links do. */
export function withTenant(path: string): string {
  const slug = tenantSlug();
  return slug ? `${path}?tenant=${encodeURIComponent(slug)}` : path;
}

/**
 * Resolved once per page load and shared: several of these links can be on
 * screen at the same time, and they all want the same answer.
 */
export function resolveSiteHome(): Promise<string> {
  cached ??= fetch(`${API_URL}/site`, { headers: tenantHeaders(), cache: 'no-store' })
    .then(async (response) => {
      if (!response.ok) return DEFAULT_HOME;
      const site = (await response.json()) as { features?: string[] };
      const features = site.features ?? [];
      // A wedding that only bought the memories feed has no website page to go
      // back to — the API refuses its content — so the feed is its home. Only
      // that one case redirects: an empty list means no package at all (the
      // original single-site deployment, or an expired one), and those keep
      // the website they have always had.
      return !features.includes('website') && features.includes('memories') ? '/memories' : DEFAULT_HOME;
    })
    .catch(() => DEFAULT_HOME)
    .then(withTenant);
  return cached;
}

export function useSiteHome(): string {
  // Starts at the bare default so the server-rendered markup and the first
  // client render agree on the href; the resolved one arrives a tick later.
  const [href, setHref] = useState(DEFAULT_HOME);
  useEffect(() => {
    let cancelled = false;
    void resolveSiteHome().then((resolved) => {
      if (!cancelled) setHref(resolved);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return href;
}
