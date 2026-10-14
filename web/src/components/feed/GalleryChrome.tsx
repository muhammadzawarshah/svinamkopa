'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { BottomNav } from './chrome';
import { TopBar } from './TopBar';

/** Initials for the monogram, from however many names we have. */
function monogramOf(coupleNames: string): string {
  if (!coupleNames) return '••';
  const names = coupleNames.split(/\s+and\s+/i);
  return names.length > 1
    ? ((names[0][0] || '') + '&' + (names[1][0] || '')).toUpperCase()
    : coupleNames.slice(0, 2).toUpperCase();
}

/**
 * The gallery's top and bottom bars.
 *
 * It resolves the couple itself rather than being handed them, because its
 * parent is a layout — and a Next layout never receives `searchParams`, so it
 * cannot know which workspace is being viewed. Fetching from the client does:
 * `api()` sends the browser's own `X-Tenant`. Passing the names down from the
 * layout meant every customer's gallery wore the original couple's monogram.
 */
export function GalleryChrome() {
  const [coupleNames, setCoupleNames] = useState('');

  useEffect(() => {
    let cancelled = false;
    api<{ brideName?: string; groomName?: string }>('/wedding')
      .then((overview) => {
        if (cancelled) return;
        setCoupleNames([overview.brideName, overview.groomName].filter(Boolean).join(' and '));
      })
      // A memories-only wedding has no `/wedding` to read. The neutral
      // monogram below is the right answer, not an error worth showing.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <TopBar monogram={monogramOf(coupleNames)} initials="YO" activeSection="gallery" onUploadApproved={() => undefined} />
      <BottomNav active="gallery" />
    </>
  );
}
