'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { FileImage, Film, X } from 'lucide-react';
import { API_URL, resolveMedia, tenantHeaders } from '@/lib/config';
import { ImageVoicePlayer } from '@/components/media/ImageVoicePlayer';
import { formatUploadTime } from '@/lib/format';
import type { Item } from '@/lib/types';

const SWIPE_THRESHOLD = 90;
type SwipeDirection = 'left' | 'right';

export function SuperAdminUploadsModal({ token, onClose, onSessionExpired, onApproved }: {
  token: string;
  onClose: () => void;
  onSessionExpired: () => void;
  onApproved: () => void;
}) {
  const [uploads, setUploads] = useState<Item[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState<SwipeDirection | null>(null);
  const [moderating, setModerating] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const previouslyFocused = useRef<Element | null>(null);
  const startX = useRef(0);
  const dragXRef = useRef(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadUploads() {
      try {
        const response = await fetch(`${API_URL}/uploads`, {
          headers: { Authorization: `Bearer ${token}`, ...tenantHeaders() },
          cache: 'no-store',
          signal: controller.signal,
        });
        if (response.status === 401 || response.status === 403) {
          onSessionExpired();
          setError('Your super-admin session has expired. Close this window and sign in again.');
          return;
        }
        if (!response.ok) throw new Error('Could not load uploaded files');
        const loaded = await response.json() as Item[];
        const pending = loaded.filter((upload) => String(upload.status ?? 'pending') === 'pending');
        setUploads(pending);
        setTotal(pending.length);
      } catch (loadError) {
        if ((loadError as Error).name !== 'AbortError') {
          setError(loadError instanceof Error ? loadError.message : 'Could not load uploaded files');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadUploads();
    return () => controller.abort();
  }, [token, onSessionExpired]);

  useEffect(() => {
    previouslyFocused.current = document.activeElement;
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      (previouslyFocused.current as HTMLElement | null)?.focus?.();
    };
  }, [onClose]);

  const topUpload = uploads[0];
  const stack = uploads.slice(0, 3);

  async function commit(direction: SwipeDirection) {
    if (!topUpload || moderating || leaving) return;
    const id = String(topUpload.id);
    const status = direction === 'left' ? 'approved' : 'rejected';

    setDragging(false);
    setLeaving(direction);
    setModerating(true);
    setActionError('');

    try {
      const [response] = await Promise.all([
        fetch(`${API_URL}/uploads/${id}/moderate`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            ...tenantHeaders(),
          },
          body: JSON.stringify({ status, moderatedBy: 'Memories Super Admin' }),
        }),
        new Promise((resolve) => window.setTimeout(resolve, 220)),
      ]);

      if (response.status === 401 || response.status === 403) {
        onSessionExpired();
        throw new Error('Your super-admin session has expired.');
      }
      if (!response.ok) {
        const detail = await response.json().catch(() => null) as { message?: string } | null;
        throw new Error(detail?.message ?? `Could not mark this upload as ${status}`);
      }

      setUploads((current) => current.filter((upload) => String(upload.id) !== id));
      if (status === 'approved') onApproved();
      setLeaving(null);
      dragXRef.current = 0;
      setDragX(0);
    } catch (moderationError) {
      setLeaving(null);
      dragXRef.current = 0;
      setDragX(0);
      setActionError(moderationError instanceof Error ? moderationError.message : 'Could not update this upload');
    } finally {
      setModerating(false);
    }
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (moderating || leaving) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    startX.current = event.clientX;
    dragXRef.current = 0;
    setDragging(true);
    setActionError('');
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!dragging || moderating || leaving) return;
    const next = event.clientX - startX.current;
    dragXRef.current = next;
    setDragX(next);
  }

  function onPointerUp() {
    if (!dragging || moderating || leaving) return;
    const distance = dragXRef.current;
    if (distance <= -SWIPE_THRESHOLD) {
      void commit('left');
      return;
    }
    if (distance >= SWIPE_THRESHOLD) {
      void commit('right');
      return;
    }
    dragXRef.current = 0;
    setDragging(false);
    setDragX(0);
  }

  function cancelDrag() {
    if (moderating || leaving) return;
    dragXRef.current = 0;
    setDragging(false);
    setDragX(0);
  }

  return (
    <div className="super-uploads-overlay" onClick={onClose}>
      <section
        className="super-uploads-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="super-uploads-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <span>Super admin</span>
            <h2 id="super-uploads-title">All uploaded files</h2>
            {!loading && !error && <p>{uploads.length} remaining of {total}</p>}
          </div>
          <button ref={closeRef} type="button" aria-label="Close uploads" onClick={onClose}><X /></button>
        </header>

        <div className="super-uploads-body">
          {loading && <p className="super-uploads-state">Loading uploads...</p>}
          {error && <p className="super-uploads-state error">{error}</p>}
          {!loading && !error && total === 0 && (
            <p className="super-uploads-state">No files have been uploaded yet.</p>
          )}
          {!loading && !error && total > 0 && uploads.length === 0 && (
            <p className="super-uploads-state">You have reached the end of this upload deck.</p>
          )}
          {!loading && !error && uploads.length > 0 && (
            <>
              <div className="super-swipe-instructions">
                <span className="approve">Swipe left to approve</span>
                <span className="reject">Swipe right to reject</span>
              </div>
              <div
                className="super-uploads-deck"
                role="group"
                aria-label="Upload moderation deck. Left approves, right rejects."
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowLeft') void commit('left');
                  if (event.key === 'ArrowRight') void commit('right');
                }}
              >
              {stack.map((upload, index) => {
                const isVideo = String(upload.mediaType) === 'video';
                const mediaUrl = resolveMedia(String(upload.fileUrl ?? ''));
                const status = String(upload.status ?? 'pending');
                const contentType = String(upload.contentType ?? 'post') === 'story' ? 'Story' : 'Post';
                const createdAt = formatUploadTime(upload.createdAt);
                const isTop = index === 0;
                const cardStyle = isTop && leaving
                  ? {
                      transform: `translateX(${leaving === 'left' ? '-145%' : '145%'}) rotate(${leaving === 'left' ? -18 : 18}deg)`,
                      transition: 'transform .22s ease',
                    }
                  : isTop
                    ? {
                        transform: `translateX(${dragX}px) rotate(${dragX / 22}deg)`,
                        transition: dragging ? 'none' : 'transform .22s ease',
                      }
                    : { transform: `translateY(${index * 10}px) scale(${1 - index * 0.04})` };
                const approveOpacity = leaving === 'left' ? 1 : Math.min(Math.max(-dragX / SWIPE_THRESHOLD, 0), 1);
                const rejectOpacity = leaving === 'right' ? 1 : Math.min(Math.max(dragX / SWIPE_THRESHOLD, 0), 1);
                return (
                  <article
                    className={isTop ? 'super-upload-card swipe-top' : 'super-upload-card'}
                    key={String(upload.id)}
                    style={{ ...cardStyle, zIndex: stack.length - index }}
                    onPointerDown={isTop ? onPointerDown : undefined}
                    onPointerMove={isTop ? onPointerMove : undefined}
                    onPointerUp={isTop ? onPointerUp : undefined}
                    onPointerCancel={isTop ? cancelDrag : undefined}
                  >
                    <div className="super-upload-media">
                      {mediaUrl ? (
                        isVideo ? (
                          <video
                            key={isTop ? 'active' : 'queued'}
                            src={mediaUrl}
                            preload={isTop ? 'auto' : 'metadata'}
                            autoPlay={isTop}
                            muted
                            loop
                            playsInline
                          />
                        ) : (
                          <>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={mediaUrl} alt={String(upload.caption ?? upload.fileName ?? 'Guest upload')} />
                            <ImageVoicePlayer src={String(upload.voiceNoteUrl ?? '')} active={isTop} />
                          </>
                        )
                      ) : (
                        <span>{isVideo ? <Film /> : <FileImage />}No preview</span>
                      )}
                      {isTop && <span className="super-swipe-stamp approve" style={{ opacity: approveOpacity }}>Approve</span>}
                      {isTop && <span className="super-swipe-stamp reject" style={{ opacity: rejectOpacity }}>Reject</span>}
                    </div>
                    <div className="super-upload-info">
                      <div>
                        <strong>{String(upload.guestName || 'Unknown guest')}</strong>
                        <span className="super-upload-badges">
                          <span className={`super-upload-type ${contentType.toLowerCase()}`}>{contentType}</span>
                          <span className={`super-upload-status ${status}`}>{status}</span>
                        </span>
                      </div>
                      <p>{String(upload.fileName || 'Unnamed file')}</p>
                      {upload.caption && <p className="caption">{String(upload.caption)}</p>}
                      {createdAt && <time>{createdAt}</time>}
                    </div>
                  </article>
                );
              })}
              </div>
              <p className="super-swipe-progress">{total - uploads.length + 1} / {total}</p>
              {moderating && <p className="super-swipe-feedback">Saving decision...</p>}
              {actionError && <p className="super-swipe-feedback error">{actionError}</p>}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
