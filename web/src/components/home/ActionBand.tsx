'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, Gift, MapPin, Radio } from 'lucide-react';
import { ActionCard } from '@/components/ActionCard';
import { GiftModal } from '@/components/home/GiftModal';
import { StreamPlayer } from '@/components/StreamPlayer';
import { t, type Lang } from '@/lib/i18n';
import type { PaymentMethod, WeddingOverview } from '@/lib/types';

/**
 * What the site offers a guest, as one soft bar under the invitation: watch,
 * gift, share, and find the place. Each is a real action — the bar reads as
 * reassurance, but every panel still does the thing it names.
 *
 * Cards stagger into view the first time the strip is scrolled into view.
 */
export function ActionBand({ overview, paymentMethods, lang = 'en' }: { overview: WeddingOverview; paymentMethods: PaymentMethod[]; lang?: Lang }) {
  const ref = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);
  const hasGiftOptions = paymentMethods.some((m) => m.active !== false);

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
        title={t(lang, 'action.liveTitle')}
        text={t(lang, 'action.liveText')}
        href={overview.streamUrl}
        action={t(lang, 'action.liveAction')}
        // Plays in the site's own player — opening an HLS (.m3u8) link in a
        // new tab would just download the playlist.
        onAction={overview.streamUrl?.trim() ? () => setLiveOpen(true) : undefined}
      />
      <ActionCard
        icon={Gift}
        title={t(lang, 'action.giftTitle')}
        text={hasGiftOptions ? t(lang, 'action.giftText') : t(lang, 'action.giftTextSimple')}
        href={overview.giftUrl}
        action={hasGiftOptions ? t(lang, 'action.giftAction') : t(lang, 'action.giftActionSimple')}
        onAction={hasGiftOptions ? () => setGiftOpen(true) : undefined}
      />
      <ActionCard
        icon={Camera}
        title="Share Moments"
        text="Upload your photos and videos, and be part of our story."
        href="/memories"
        action="Open memories"
      />
      <ActionCard
        icon={MapPin}
        title={t(lang, 'action.venueTitle')}
        text={[overview.venueName?.trim(), overview.venueAddress?.trim()].filter(Boolean).join(', ') || t(lang, 'footer.detailsSoon')}
        href={overview.mapUrl}
        action={t(lang, 'action.venueAction')}
      />
      {giftOpen && <GiftModal methods={paymentMethods} onClose={() => setGiftOpen(false)} />}
      {liveOpen && (
        <StreamPlayer
          url={overview.streamUrl}
          title={overview.liveTitle?.trim() || t(lang, 'action.liveTitle')}
          onClose={() => setLiveOpen(false)}
        />
      )}
    </section>
  );
}
