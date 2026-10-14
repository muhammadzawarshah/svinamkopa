'use client';

import { useRef, useState, type PointerEvent } from 'react';
import Link from 'next/link';
import { resolveMedia } from '@/lib/config';
import { t, type Lang } from '@/lib/i18n';
import type { GuestUpload } from '@/lib/types';
import { ImageVoicePlayer } from '@/components/media/ImageVoicePlayer';

const TAP_THRESHOLD = 10; // px — below this, a pointer-up is treated as a tap, not a drag
const SWIPE_THRESHOLD = 90; // px — drag distance that commits a card instead of snapping back

/**
 * One photo/video at a time, swiped or tapped left/right to move through the
 * deck — mirrors a Tinder-style card stack. Hand-built on pointer events since
 * the repo has no gesture/carousel library.
 */
export function SwipeDeck({ uploads, lang = 'en' }: { uploads: GuestUpload[]; lang?: Lang }) {
  const [index, setIndex] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState<'left' | 'right' | null>(null);
  const startX = useRef(0);

  const atStart = index === 0;
  const done = index >= uploads.length;
  const stack = uploads.slice(index, index + 3);

  function commit(direction: 'left' | 'right') {
    setDragging(false);
    setLeaving(direction);
    window.setTimeout(() => {
      setLeaving(null);
      setDragX(0);
      setIndex((current) => current + (direction === 'left' ? 1 : -1));
    }, 220);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (leaving) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    startX.current = event.clientX;
    setDragging(true);
  }
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    setDragX(event.clientX - startX.current);
  }
  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    const dx = dragX;
    if (Math.abs(dx) < TAP_THRESHOLD) {
      const rect = event.currentTarget.getBoundingClientRect();
      const tappedLeftHalf = event.clientX - rect.left < rect.width / 2;
      setDragging(false);
      setDragX(0);
      if (tappedLeftHalf) { if (!atStart) commit('right'); } else commit('left');
      return;
    }
    if (dx < -SWIPE_THRESHOLD) { commit('left'); return; }
    if (dx > SWIPE_THRESHOLD && !atStart) { commit('right'); return; }
    setDragging(false);
    setDragX(0);
  }

  if (done) {
    return (
      <div className="swipe-end">
        <p>{t(lang, 'gallery.endOfDeck')}</p>
        <Link href="/gallery" className="primary-button">{t(lang, 'gallery.backToEvents')}</Link>
      </div>
    );
  }

  return (
    <div className="swipe-deck">
      {stack.map((upload, i) => {
        const isTop = i === 0;
        const style = isTop && leaving
          ? { transform: `translateX(${leaving === 'left' ? '-140%' : '140%'}) rotate(${leaving === 'left' ? -18 : 18}deg)`, transition: 'transform .22s ease' }
          : isTop
            ? { transform: `translateX(${dragX}px) rotate(${dragX / 20}deg)`, transition: dragging ? 'none' : 'transform .22s ease' }
            : { transform: `translateY(${i * 10}px) scale(${1 - i * 0.04})` };

        return (
          <div
            key={upload.id}
            className={isTop ? 'swipe-card swipe-card-top' : 'swipe-card'}
            style={style}
            onPointerDown={isTop ? onPointerDown : undefined}
            onPointerMove={isTop ? onPointerMove : undefined}
            onPointerUp={isTop ? onPointerUp : undefined}
            onPointerCancel={isTop ? onPointerUp : undefined}
          >
            {upload.mediaType === 'video' ? (
              <video src={resolveMedia(upload.fileUrl)} muted playsInline preload="metadata" controls={isTop} />
            ) : (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={resolveMedia(upload.fileUrl)} alt={upload.caption || upload.guestName} draggable={false} />
                <ImageVoicePlayer src={upload.voiceNoteUrl} active={isTop} />
              </>
            )}
            <div className="swipe-card-overlay">
              <strong>{upload.guestName}</strong>
              {upload.caption && <span>{upload.caption}</span>}
            </div>
          </div>
        );
      })}
      <div className="swipe-progress">{index + 1} / {uploads.length}</div>
    </div>
  );
}
