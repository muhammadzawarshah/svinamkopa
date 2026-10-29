'use client';

import { useState } from 'react';
import { Radio } from 'lucide-react';
import { StreamPlayer } from '@/components/StreamPlayer';
import { useLivePoll } from '@/lib/live-status';
import type { WeddingOverview } from '@/lib/types';

/** Floating "LIVE NOW" pill shown across the site while the couple is
 *  broadcasting. Opens the in-site player (HLS/YouTube/MP4). Live status is
 *  re-checked while the page is open, so the pill appears without a reload. */
export function LiveBanner({ overview }: { overview: WeddingOverview }) {
  const [open, setOpen] = useState(false);
  const status = useLivePoll<Pick<WeddingOverview, 'liveIsActive' | 'streamUrl'>>('/wedding', overview);

  const streamUrl = status.streamUrl?.trim() ?? '';
  const live = status.liveIsActive === true && Boolean(streamUrl);
  if (!live) return null;

  const title = overview.liveTitle?.trim() || 'We are live now';

  return (
    <>
      <button type="button" className="live-banner" onClick={() => setOpen(true)}>
        <span className="live-dot" /><Radio size={16} />LIVE NOW · Watch
      </button>
      {open && <StreamPlayer url={streamUrl} title={title} onClose={() => setOpen(false)} />}
    </>
  );
}
