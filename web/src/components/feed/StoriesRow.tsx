'use client';

import { Play } from 'lucide-react';
import { ResponsiveMemoryImage } from '@/components/media/ResponsiveMemoryImage';
import { useUploadLauncher } from '@/components/upload/UploadLauncher';
import { resolveMedia, resolveVideoPoster } from '@/lib/config';
import { avatarColorFor } from '@/lib/memory-model';
import type { StoryUpload } from '@/lib/types';

/** Unlimited approved user Stories. Explicit Stories and all videos use the
 * same moderation queue, and appear here only after approval. */
export function StoriesRow({
  stories,
  addCoverUrl,
  onOpenStory,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
}: {
  stories: StoryUpload[];
  addCoverUrl?: string;
  onOpenStory: (index: number) => void;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
}) {
  const { open } = useUploadLauncher();
  const addCover = resolveMedia(addCoverUrl ?? '');

  return (
    <div
      className="stories"
      onScroll={(event) => {
        const row = event.currentTarget;
        if (hasMore && !loadingMore && row.scrollWidth - row.scrollLeft - row.clientWidth < 360) onLoadMore?.();
      }}
    >
      <button type="button" className="story add" onClick={() => open('story')}>
        <span className="story-top">
          {addCover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={addCover} alt="" />
          ) : (
            <span className="story-blank" aria-hidden />
          )}
        </span>
        <span className="plus">+</span>
        <span className="lbl">Add story</span>
      </button>

      {stories.map((story, index) => {
        const mediaUrl = resolveMedia(story.fileUrl ?? '');
        const posterUrl = story.mediaType === 'video' ? resolveVideoPoster(story.fileUrl) : '';
        const initials = story.guestName.trim().slice(0, 2).toUpperCase() || 'GU';
        return (
          <button
            type="button"
            className="story"
            key={story.id}
            onClick={() => onOpenStory(index)}
            aria-label={story.mediaType === 'video' ? `Play ${story.guestName || 'guest'} video story` : undefined}
          >
            {mediaUrl ? (
              story.mediaType === 'video' ? (
                <span className="story-video-preview">
                  {posterUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={posterUrl} loading="lazy" decoding="async" alt="" onError={(event) => { event.currentTarget.hidden = true; }} />
                  )}
                  <span className="story-video-play" aria-hidden><Play /></span>
                </span>
              ) : (
                <ResponsiveMemoryImage src={story.fileUrl ?? ''} sizes="112px" loading="lazy" alt="" />
              )
            ) : (
              <span className="story-blank" style={{ background: avatarColorFor(index) }} aria-hidden />
            )}
            <span className="rim story-initials" style={{ background: avatarColorFor(index) }}>{initials}</span>
            {story.mediaType === 'video' && <span className="story-kind">Video</span>}
            <span className="cap">{story.guestName || 'Guest'}</span>
          </button>
        );
      })}
      {hasMore && (
        <button type="button" className="story story-load-more" disabled={loadingMore} onClick={() => onLoadMore?.()}>
          <span className="story-load-more-icon" aria-hidden>{loadingMore ? '...' : '+'}</span>
          <span>{loadingMore ? 'Loading' : 'More stories'}</span>
        </button>
      )}
    </div>
  );
}
