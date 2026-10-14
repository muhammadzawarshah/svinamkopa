'use client';

import { useState } from 'react';
import { Radio } from 'lucide-react';
import { StreamPlayer } from '@/components/StreamPlayer';
import type { WeddingOverview } from '@/lib/types';

/** Floating "LIVE NOW" pill shown across the site while the couple is
 *  broadcasting. Opens the in-site player (HLS/YouTube/MP4). */
export function LiveBanner({ overview }: { overview: WeddingOverview }) {
  const [open, setOpen] = useState(false);

  const live = overview.liveIsActive === true && Boolean(overview.streamUrl?.trim());
  if (!live) return null;

  const title = overview.liveTitle?.trim() || 'We are live now';

  return (
    <>
      <button type="button" className="live-banner" onClick={() => setOpen(true)}>
        <span className="live-dot" /><Radio size={16} />LIVE NOW · Watch
      </button>
      {open && <StreamPlayer url={overview.streamUrl} title={title} onClose={() => setOpen(false)} />}
    </>
  );
}
