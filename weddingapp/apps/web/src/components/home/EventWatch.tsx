'use client';

import { useState } from 'react';
import { Play, Radio } from 'lucide-react';
import { StreamPlayer } from '@/components/StreamPlayer';
import type { WeddingEvent } from '@/lib/types';

/** Per-event "watch" control: a live button while streaming, otherwise a
 *  "watch recording" button once a recording is available. */
export function EventWatch({ event }: { event: WeddingEvent }) {
  const [open, setOpen] = useState(false);

  const live = event.isLive === true && Boolean(event.streamUrl?.trim());
  const recordingUrl = event.recordingUrl?.trim() || (!event.isLive ? event.streamUrl?.trim() : '') || '';
  const url = live ? (event.streamUrl as string) : recordingUrl;

  if (!url) return null;

  return (
    <>
      {live ? (
        <button type="button" className="event-live-btn" onClick={() => setOpen(true)}>
          <span className="live-dot" /><Radio size={15} />Watch live
        </button>
      ) : (
        <button type="button" className="event-watch-btn" onClick={() => setOpen(true)}>
          <Play size={15} />Watch recording
        </button>
      )}
      {open && <StreamPlayer url={url} title={event.title} onClose={() => setOpen(false)} />}
    </>
  );
}
