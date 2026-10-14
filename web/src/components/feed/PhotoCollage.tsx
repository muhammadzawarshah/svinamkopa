'use client';

import { Play } from 'lucide-react';
import { ResponsiveMemoryImage } from '@/components/media/ResponsiveMemoryImage';
import { resolveMedia, resolveVideoPoster } from '@/lib/config';
import type { FeedMemory } from '@/lib/feed';

const FALLBACK_RATIO = '4 / 3';

/**
 * The photo grid inside a post, matching the reference's `.cg` block:
 *
 *   1  — .g1  full width
 *   2  — .g2  two squares
 *   3  — .g3  one 16:9 across the top, two squares below
 *   4+ — .g4  2x2, with "+N" over the fourth tile
 *
 * The single-photo layout takes its shape from the photo's real width/height,
 * falling back to 4:3 when a row has none — which is every production row until
 * the image-meta backfill runs. The multi-photo layouts keep the reference's
 * fixed ratios and crop to fill; that is what makes a column of mixed portrait
 * and landscape read as one feed.
 */
export function PhotoCollage({
  memories,
  alt,
  onOpen,
}: {
  memories: FeedMemory[];
  alt: string;
  onOpen: (index: number) => void;
}) {
  const usable = memories.filter((memory) => resolveMedia(memory.fileUrl ?? ''));
  if (usable.length === 0) return null;

  const shown = usable.slice(0, 4);
  const extra = usable.length - shown.length;
  const grid = shown.length === 1 ? 'g1' : shown.length === 2 ? 'g2' : shown.length === 3 ? 'g3' : 'g4';

  return (
    <div className={`cg ${grid}`}>
      {shown.map((memory, index) => {
        const style = grid === 'g1' ? { aspectRatio: singleRatio(memory) } : undefined;
        return (
          <button
            key={memory.id}
            type="button"
            onClick={() => onOpen(index)}
            aria-label={memory.mediaType === 'video'
              ? `Play video ${index + 1} of ${usable.length}`
              : `Open photo ${index + 1} of ${usable.length}`}
          >
            {memory.mediaType === 'video' ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveVideoPoster(memory.fileUrl)}
                  loading="lazy"
                  decoding="async"
                  alt=""
                  style={style}
                  onError={(event) => { event.currentTarget.hidden = true; }}
                />
                <span className="feed-video-play" aria-hidden><Play /></span>
              </>
            ) : (
              <ResponsiveMemoryImage
                src={memory.fileUrl ?? ''}
                sizes={grid === 'g1' ? '(max-width: 720px) 100vw, 680px' : '(max-width: 720px) 50vw, 340px'}
                loading="lazy"
                alt={alt}
                style={style}
              />
            )}
            {index === 3 && extra > 0 && <span className="plus">+{extra}</span>}
          </button>
        );
      })}
    </div>
  );
}

function singleRatio(memory: FeedMemory): string {
  if (!memory.width || !memory.height) {
    // Not an error — the tile still renders. It means backfill-image-meta has
    // not reached this row.
    console.warn(`[feed] memory ${memory.id} has no width/height; falling back to 4:3`);
    return FALLBACK_RATIO;
  }
  return `${memory.width} / ${memory.height}`;
}
