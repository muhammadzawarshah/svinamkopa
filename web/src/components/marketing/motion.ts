'use client';

/**
 * Whether this visitor should get the 3D behaviour at all.
 *
 * Two gates, both required: a fine pointer (so phones and tablets, where a
 * tilt that follows a finger is meaningless and costs battery, run none of
 * it) and no reduced-motion preference.
 */
export function motionAllowed(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return (
    window.matchMedia('(pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Runs `fn` at most once per frame.
 *
 * Scroll and pointermove both fire far faster than the screen refreshes;
 * writing a transform on every event is work thrown away before it is ever
 * painted.
 */
export function rafThrottle<T extends unknown[]>(fn: (...args: T) => void) {
  let queued = false;
  let last: T;
  return (...args: T) => {
    last = args;
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      fn(...last);
    });
  };
}
