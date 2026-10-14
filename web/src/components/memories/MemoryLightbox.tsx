'use client';

import { useEffect, useRef, type TouchEvent as ReactTouchEvent } from 'react';
import { useRouter } from 'next/navigation';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import { resolveMedia } from '@/lib/config';
import { altTextFor, captionOrNull, guestNameOrFallback } from '@/lib/memory-helpers';
import { EMPTY_REACTIONS, type ReactionState } from '@/lib/reactions';
import type { GuestUpload } from '@/lib/types';
import { TileReactionControl } from './TileReactionControl';
import { ImageVoicePlayer } from '@/components/media/ImageVoicePlayer';

const SWIPE_THRESHOLD = 50;

function relativeTime(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

/** Full-viewport portal-style overlay: keyboard nav, focus trap, swipe on
 *  touch, and a `?memory={id}` deep link so a photo can be shared directly. */
export function MemoryLightbox({ memories, index, reaction, onReactionChange, onNavigate, onClose }: {
  memories: GuestUpload[];
  index: number;
  reaction: ReactionState;
  onReactionChange: (id: string, next: ReactionState) => void;
  onNavigate: (nextIndex: number) => void;
  onClose: () => void;
}) {
  const memory = memories[index];
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previouslyFocused = useRef<Element | null>(null);
  const touchStartX = useRef<number | null>(null);
  const router = useRouter();

  useEffect(() => {
    previouslyFocused.current = document.activeElement;
    closeBtnRef.current?.focus();
    document.body.style.overflow = 'hidden';

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') { onClose(); return; }
      if (event.key === 'ArrowLeft' && index > 0) { onNavigate(index - 1); return; }
      if (event.key === 'ArrowRight' && index < memories.length - 1) { onNavigate(index + 1); return; }
      if (event.key === 'Tab') {
        const focusables = dialogRef.current?.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (!focusables || focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      (previouslyFocused.current as HTMLElement | null)?.focus?.();
    };
  }, [index, memories.length, onClose, onNavigate]);

  // Deep link: ?memory={id}, cleaned up on close.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    params.set('memory', memory.id);
    router.replace(`?${params.toString()}`, { scroll: false });
    return () => {
      const cleared = new URLSearchParams(window.location.search);
      cleared.delete('memory');
      const query = cleared.toString();
      router.replace(query ? `?${query}` : window.location.pathname, { scroll: false });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memory.id]);

  // Preload the neighbouring photos so arrow/swipe nav feels instant.
  useEffect(() => {
    [memories[index - 1], memories[index + 1]].forEach((neighbor) => {
      if (!neighbor || neighbor.mediaType === 'video') return;
      const img = new Image();
      img.src = resolveMedia(neighbor.fileUrl);
    });
  }, [index, memories]);

  function onTouchStart(event: ReactTouchEvent<HTMLDivElement>) {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  }
  function onTouchEnd(event: ReactTouchEvent<HTMLDivElement>) {
    if (touchStartX.current === null) return;
    const dx = (event.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) < SWIPE_THRESHOLD) return;
    if (dx < 0 && index < memories.length - 1) onNavigate(index + 1);
    if (dx > 0 && index > 0) onNavigate(index - 1);
  }

  const src = resolveMedia(memory.fileUrl);
  const isVideo = memory.mediaType === 'video';
  const caption = captionOrNull(memory.caption);

  return (
    <div
      className="mem-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={`Photo shared by ${guestNameOrFallback(memory.guestName)}`}
      onClick={onClose}
    >
      <div
        className="mem-lightbox-stage"
        ref={dialogRef}
        onClick={(event) => event.stopPropagation()}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <button ref={closeBtnRef} type="button" className="mem-lightbox-close" aria-label="Close" onClick={onClose}>
          <X size={20} />
        </button>
        {index > 0 && (
          <button type="button" className="mem-lightbox-nav prev" aria-label="Previous photo" onClick={() => onNavigate(index - 1)}>
            <ChevronLeft size={24} />
          </button>
        )}
        {index < memories.length - 1 && (
          <button type="button" className="mem-lightbox-nav next" aria-label="Next photo" onClick={() => onNavigate(index + 1)}>
            <ChevronRight size={24} />
          </button>
        )}
        <div className="mem-lightbox-media">
          {isVideo ? (
            <video src={src} controls playsInline />
          ) : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={altTextFor(memory)} />
              <ImageVoicePlayer src={memory.voiceNoteUrl} />
            </>
          )}
        </div>
        <div className="mem-lightbox-info">
          <strong>{guestNameOrFallback(memory.guestName)}</strong>
          <span className="mem-lightbox-time">{relativeTime(memory.createdAt)}</span>
          {caption && <p>{caption}</p>}
          <TileReactionControl
            uploadId={memory.id}
            state={reaction ?? EMPTY_REACTIONS}
            onChange={(next) => onReactionChange(memory.id, next)}
            variant="row"
          />
        </div>
      </div>
    </div>
  );
}
