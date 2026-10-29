'use client';

import { useState } from 'react';
import { Play, Radio } from 'lucide-react';
import { StreamPlayer } from '@/components/StreamPlayer';
import { useLivePoll } from '@/lib/live-status';
import type { WeddingEvent } from '@/lib/types';

/** Per-event "watch" control: a live button while streaming, otherwise a
 *  "watch recording" button once a recording is available. The live link is
 *  never offered as a recording — before the event it would only show a
 *  stream that hasn't started. Live status is re-checked while the page is open. */
export function EventWatch({ event }: { event: WeddingEvent }) {
  const [open, setOpen] = useState(false);
  const latest = useLivePoll<WeddingEvent[] | null>('/wedding/events', null)?.find((e) => e.id === event.id) ?? event;

  const streamUrl = latest.streamUrl?.trim() ?? '';
  const live = latest.isLive === true && Boolean(streamUrl);
  const url = live ? streamUrl : latest.recordingUrl?.trim() ?? '';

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
