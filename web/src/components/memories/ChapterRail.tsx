'use client';

import { useEffect, useState } from 'react';
import type { WeddingEvent } from '@/lib/types';

/**
 * Sticky, horizontally-scrollable pills — one per chapter with its photo
 * count. Active state is driven by a single shared IntersectionObserver over
 * every chapter section (not one observer per chapter).
 */
export function ChapterRail({ events, sectionEls }: { events: WeddingEvent[]; sectionEls: Map<string, HTMLElement> }) {
  const [active, setActive] = useState(events[0]?.id ?? '');

  useEffect(() => {
    const els = events
      .map((event) => sectionEls.get(event.id))
      .filter((el): el is HTMLElement => !!el);
    if (!els.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) setActive(visible[0].target.id.replace('chapter-', ''));
      },
      { rootMargin: '-45% 0px -50% 0px', threshold: [0, 0.25, 0.5, 1] },
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events]);

  function goTo(id: string) {
    const el = sectionEls.get(id);
    if (!el) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }

  if (events.length === 0) return null;

  return (
    <nav className="mem-rail" aria-label="Chapters">
      <div className="mem-rail-scroll">
        {events.map((event) => (
          <button
            key={event.id}
            type="button"
            className={active === event.id ? 'mem-rail-pill active' : 'mem-rail-pill'}
            aria-current={active === event.id ? 'true' : undefined}
            onClick={() => goTo(event.id)}
          >
            {event.title}<span>{event.count ?? 0}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
