'use client';

import { useEffect } from 'react';
import { motionAllowed, rafThrottle } from './motion';

/**
 * Drifts every `[data-parallax]` layer as the page scrolls, and flips the
 * header's scrolled state.
 *
 * One passive listener for the whole page rather than one per layer, and a
 * layer that is nowhere near the viewport is skipped entirely — the cost of
 * scrolling should not grow with the number of photos on the page.
 */
export function Parallax() {
  useEffect(() => {
    const header = document.querySelector('.lp-header');
    const layers = Array.from(document.querySelectorAll<HTMLElement>('[data-parallax]'));
    const allowed = motionAllowed();

    const onScroll = rafThrottle(() => {
      const y = window.scrollY;
      header?.classList.toggle('is-scrolled', y > 8);
      if (!allowed) return;

      for (const layer of layers) {
        const box = layer.getBoundingClientRect();
        // Off-screen layers move nothing anyone can see.
        if (box.bottom < -200 || box.top > window.innerHeight + 200) continue;
        const factor = Number(layer.dataset.parallax) || 0.12;
        layer.style.setProperty('--py', `${(box.top + window.scrollY - y) * -factor}px`);
      }
    });

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return null;
}
