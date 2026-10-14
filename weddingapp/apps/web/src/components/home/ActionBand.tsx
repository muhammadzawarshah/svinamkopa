'use client';

import { useEffect, useRef, useState } from 'react';
import { Gift, MapPin, Radio } from 'lucide-react';
import { ActionCard } from '@/components/ActionCard';
import type { WeddingOverview } from '@/lib/types';

/**
 * The three primary guest actions (live stream, gift, venue map), shown right
 * below the hero. Cards stagger into view the first time the strip is scrolled
 * into the viewport.
 */
export function ActionBand({ overview }: { overview: WeddingOverview }) {
  const ref = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={ref} className={`action-band${inView ? ' in-view' : ''}`} id="live">
      <ActionCard
        icon={Radio}
        title="Live ceremony"
        text="Join the celebration from anywhere when the broadcast room opens."
        href={overview.streamUrl}
        action="Open live room"
      />
      <ActionCard
        icon={Gift}
        title="Send a gift"
        text="Share your blessings through the couple's secure PayPal gift link."
        href={overview.giftUrl}
        action="Open gift link"
      />
      <ActionCard
        icon={MapPin}
        title="Find the venue"
        text={`${overview.venueName}, ${overview.venueAddress}`}
        href={overview.mapUrl}
        action="Open map"
      />
    </section>
  );
}
