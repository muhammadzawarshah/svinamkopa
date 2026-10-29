'use client';

import { useEffect, useState } from 'react';
import { API_URL, tenantHeaders } from './config';

// The public pages are server-rendered and cached, so a guest who opened the
// site before the couple went live would never see the LIVE button without a
// reload. Live controls re-read their API path on an interval instead; every
// component on the page watching the same path shares one request.

const POLL_MS = 20_000;

type Entry = { listeners: Set<(data: unknown) => void>; timer?: ReturnType<typeof setInterval> };
const entries = new Map<string, Entry>();

async function refresh(path: string, entry: Entry) {
  try {
    const res = await fetch(`${API_URL}${path}`, { headers: tenantHeaders(), cache: 'no-store' });
    if (!res.ok) return;
    const data: unknown = await res.json();
    entry.listeners.forEach((listener) => listener(data));
  } catch {
    // Offline for a moment — keep showing the last known state.
  }
}

/** Returns `initial` (the server-rendered value) and then the latest response
 *  for `path`, re-fetched every POLL_MS while mounted. */
export function useLivePoll<T>(path: string, initial: T): T {
  const [data, setData] = useState(initial);

  useEffect(() => {
    const entry = entries.get(path) ?? { listeners: new Set() };
    entries.set(path, entry);
    const listener = (next: unknown) => setData(next as T);
    entry.listeners.add(listener);
    entry.timer ??= setInterval(() => void refresh(path, entry), POLL_MS);

    return () => {
      entry.listeners.delete(listener);
      if (entry.listeners.size === 0) {
        clearInterval(entry.timer);
        entries.delete(path);
      }
    };
  }, [path]);

  return data;
}
