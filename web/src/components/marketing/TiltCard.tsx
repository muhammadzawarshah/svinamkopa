'use client';

import { useEffect, useRef } from 'react';
import { motionAllowed, rafThrottle } from './motion';

const MAX_Y = 11;
const MAX_X = 15;

/**
 * The invitation card that follows the pointer.
 *
 * The rotation is written to CSS custom properties rather than to a
 * `transform` string, so the browser interpolates one declaration instead of
 * re-parsing a new one on every move — and the card's children can read the
 * same variables to sit at their own depths.
 */
export function TiltCard({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node || !motionAllowed()) return;

    const move = rafThrottle((event: PointerEvent) => {
      const box = node.getBoundingClientRect();
      const px = (event.clientX - box.left) / box.width;
      const py = (event.clientY - box.top) / box.height;
      node.style.setProperty('--ry', `${(px - 0.5) * 2 * MAX_Y}deg`);
      node.style.setProperty('--rx', `${(0.5 - py) * 2 * MAX_X}deg`);
      node.style.setProperty('--mx', `${px * 100}%`);
      node.style.setProperty('--my', `${py * 100}%`);
    });

    const enter = () => {
      node.classList.add('is-tilting');
      node.style.setProperty('--sheen', '1');
    };
    const leave = () => {
      node.classList.remove('is-tilting');
      node.style.setProperty('--sheen', '0');
      // Back to flat, and let the CSS transition carry it rather than snapping.
      node.style.setProperty('--ry', '0deg');
      node.style.setProperty('--rx', '0deg');
    };

    node.addEventListener('pointerenter', enter);
    node.addEventListener('pointermove', move as EventListener);
    node.addEventListener('pointerleave', leave);
    return () => {
      node.removeEventListener('pointerenter', enter);
      node.removeEventListener('pointermove', move as EventListener);
      node.removeEventListener('pointerleave', leave);
    };
  }, []);

  return <div ref={ref} className={className}>{children}</div>;
}
