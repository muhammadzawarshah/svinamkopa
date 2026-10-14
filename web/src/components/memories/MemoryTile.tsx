'use client';

import { useState, type CSSProperties } from 'react';
import { Play } from 'lucide-react';
import { resolveMedia } from '@/lib/config';
import { altTextFor, aspectRatioOf, firstNameOf, initialsOf } from '@/lib/memory-helpers';
import type { ReactionState } from '@/lib/reactions';
import type { GuestUpload } from '@/lib/types';
import { BlurhashCanvas } from './BlurhashCanvas';
import { TileReactionControl } from './TileReactionControl';

/** One photo/video in the masonry grid: real aspect ratio, blurhash placeholder
 *  until it loads, attribution + reaction scrim on hover/focus (always on touch). */
export function MemoryTile({ memory, featured, staggerIndex = 0, reaction, onReactionChange, onOpen }: {
  memory: GuestUpload;
  featured?: boolean;
  /** Entrance-animation stagger slot (0-11) — mounts already only happen once
   *  a chapter is near the viewport, so a plain CSS animation-delay on mount
   *  satisfies "fade in once on first reveal, never replay on scroll back". */
  staggerIndex?: number;
  reaction: ReactionState;
  onReactionChange: (next: ReactionState) => void;
  onOpen: () => void;
}) {
  const [loaded, setLoaded] = useState(false);
  const ratio = aspectRatioOf(memory);
  const isVideo = memory.mediaType === 'video';
  const src = resolveMedia(memory.fileUrl);
  const style = { aspectRatio: ratio, '--mem-i': staggerIndex } as CSSProperties;

  return (
    <li className={featured ? 'mem-tile-item featured' : 'mem-tile-item'} style={style}>
      <button type="button" className="mem-tile" onClick={onOpen}>
        {memory.blurhash && !loaded && <BlurhashCanvas hash={memory.blurhash} />}
        {isVideo ? (
          <video src={src} muted preload="metadata" onLoadedData={() => setLoaded(true)} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={(el) => {
              // A cached image can finish loading before this handler attaches,
              // so `onLoad` never fires — check `.complete` directly on mount.
              if (el?.complete) setLoaded(true);
            }}
            src={src}
            alt={altTextFor(memory)}
            loading={featured ? 'eager' : 'lazy'}
            decoding="async"
            onLoad={() => setLoaded(true)}
            className={loaded ? 'mem-tile-img loaded' : 'mem-tile-img'}
          />
        )}
        {isVideo && <span className="mem-tile-play"><Play size={22} /></span>}
        <span className="mem-tile-scrim">
          <span className="mem-tile-attribution">
            <span className="mem-tile-avatar">{initialsOf(memory.guestName)}</span>
            {firstNameOf(memory.guestName)}
          </span>
        </span>
      </button>
      <TileReactionControl uploadId={memory.id} state={reaction} onChange={onReactionChange} />
    </li>
  );
}
