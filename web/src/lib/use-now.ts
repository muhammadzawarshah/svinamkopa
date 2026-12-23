'use client';

import { useSyncExternalStore } from 'react';

/**
 * The current time for rendering ("is this meeting still ahead?"), refreshed
 * every 30 seconds. Reading Date.now() while rendering gives a different answer
 * on every render; this gives every component the same, steady value.
 * On the server, and while hydrating, it is 0 so the HTML always matches.
 */
const TICK_MS = 30_000;
const listeners = new Set<() => void>();
let current = 0;
let timer: ReturnType<typeof setInterval> | undefined;

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  if (!timer) {
    current = Date.now();
    timer = setInterval(() => { current = Date.now(); listeners.forEach(listener => listener()); }, TICK_MS);
  }
  return () => {
    listeners.delete(onChange);
    if (!listeners.size && timer) { clearInterval(timer); timer = undefined; }
  };
}

export function useNow(): number {
  return useSyncExternalStore(subscribe, () => current, () => 0);
}
