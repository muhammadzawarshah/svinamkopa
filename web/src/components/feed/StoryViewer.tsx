'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Volume2, X } from 'lucide-react';
import { resolveMedia, resolveVideoPoster } from '@/lib/config';
import { watermarkedDownloadUrl } from '@/lib/download-media';
import type { StoryUpload } from '@/lib/types';
import { ImageVoicePlayer } from '@/components/media/ImageVoicePlayer';
import { ResponsiveMemoryImage } from '@/components/media/ResponsiveMemoryImage';

export function StoryViewer({ stories, index, eventTitles, onNavigate, onClose }: {
  stories: StoryUpload[];
  index: number;
  eventTitles: Record<string, string>;
  onNavigate: (index: number) => void;
  onClose: () => void;
}) {
  const story = stories[index];
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);

  const playWithSound = useCallback((video: HTMLVideoElement) => {
    video.muted = false;
    video.volume = 1;
    const request = video.play();
    if (request !== undefined) {
      void request
        .then(() => {
          if (videoRef.current === video) setPlaybackBlocked(false);
        })
        .catch(() => {
          if (videoRef.current === video) setPlaybackBlocked(true);
        });
    }
  }, []);

  const attachVideo = useCallback((video: HTMLVideoElement | null) => {
    videoRef.current = video;
    if (video) playWithSound(video);
  }, [playWithSound]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft') onNavigate((index - 1 + stories.length) % stories.length);
      if (event.key === 'ArrowRight') onNavigate((index + 1) % stories.length);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [index, onClose, onNavigate, stories.length]);

  useEffect(() => {
    if (!story || story.mediaType === 'video' || stories.length < 2) return;
    const timer = window.setTimeout(() => onNavigate((index + 1) % stories.length), 6000);
    return () => window.clearTimeout(timer);
  }, [index, onNavigate, stories.length, story]);

  if (!story) return null;
  const mediaUrl = resolveMedia(story.fileUrl ?? '');
  const eventTitle = story.eventId ? eventTitles[story.eventId] : undefined;
  const next = () => onNavigate((index + 1) % stories.length);
  const previous = () => onNavigate((index - 1 + stories.length) % stories.length);

  return (
    <div className="story-viewer" role="dialog" aria-modal="true" aria-label={`${story.guestName || 'Guest'} story`} onClick={onClose}>
      <section className="story-viewer-card" onClick={(event) => event.stopPropagation()}>
        <div className="story-viewer-progress" aria-hidden>
          <span style={{ width: `${((index + 1) / stories.length) * 100}%` }} />
        </div>
        <header>
          <div>
            <strong>{story.guestName || 'Guest'}</strong>
            <span>{eventTitle || 'Wedding story'}{story.createdAt ? ` · ${new Date(story.createdAt).toLocaleDateString()}` : ''}</span>
          </div>
          <a className="story-viewer-download" href={watermarkedDownloadUrl(story.id)} target="_blank" rel="noopener noreferrer" aria-label="Download with A and A wedding watermark"><Download /></a>
          <button type="button" aria-label="Close stories" onClick={onClose}><X /></button>
        </header>

        <div className="story-viewer-media">
          {story.mediaType === 'video' ? (
            <>
              <video ref={attachVideo} key={story.id} src={mediaUrl} poster={resolveVideoPoster(story.fileUrl)} autoPlay controls controlsList="nodownload" playsInline preload="auto" onPlay={() => setPlaybackBlocked(false)} onContextMenu={(event) => event.preventDefault()} onEnded={stories.length > 1 ? next : undefined} />
              {playbackBlocked && (
                <button
                  type="button"
                  className="story-viewer-play"
                  onClick={() => {
                    if (videoRef.current) playWithSound(videoRef.current);
                  }}
                >
                  <Volume2 /> Play video with sound
                </button>
              )}
            </>
          ) : (
            <>
              <ResponsiveMemoryImage src={story.fileUrl ?? ''} sizes="100vw" loading="eager" alt={story.caption || `Story shared by ${story.guestName || 'a guest'}`} onContextMenu={(event) => event.preventDefault()} />
              <ImageVoicePlayer src={story.voiceNoteUrl} />
            </>
          )}
          {story.caption && <p>{story.caption}</p>}
        </div>

        {stories.length > 1 && (
          <>
            <button type="button" className="story-viewer-nav previous" aria-label="Previous story" onClick={previous}><ChevronLeft /></button>
            <button type="button" className="story-viewer-nav next" aria-label="Next story" onClick={next}><ChevronRight /></button>
          </>
        )}
        <span className="story-viewer-count">{index + 1} / {stories.length}</span>
      </section>
    </div>
  );
}
