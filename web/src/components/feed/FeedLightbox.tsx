'use client';

import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { resolveMedia } from '@/lib/config';
import { watermarkedDownloadUrl } from '@/lib/download-media';
import { postAge, type FeedPost } from '@/lib/feed';
import { avatarColorFor, displayNameOrFallback } from '@/lib/memory-model';
import { ChatIcon, GlobeIcon, ShareIcon } from './icons';
import { FeedReactionControl, FeedReactionSummary, PostComments } from './PostCard';
import { ImageVoicePlayer } from '@/components/media/ImageVoicePlayer';
import { ResponsiveMemoryImage } from '@/components/media/ResponsiveMemoryImage';
import { SuperAdminMediaActions } from './SuperAdminMediaActions';

/** How far a finger has to travel before it counts as a swipe. */
const SWIPE_PX = 40;

/**
 * The reference's `.lb`: photo on a dark stage on the left, post detail on the
 * right. Escape closes, arrow keys and horizontal swipes move between the
 * photos of the post. Below 900px the side panel is hidden and the stage fills
 * the screen.
 */
export function FeedLightbox({
  post,
  index,
  eventTitle,
  onNavigate,
  onClose,
  onReact,
  onAddComment,
  onShare,
  onDeleted,
}: {
  post: FeedPost;
  index: number;
  eventTitle?: string;
  onNavigate: (nextIndex: number) => void;
  onClose: () => void;
  onReact: (emoji: string) => void;
  onAddComment: (body: string) => Promise<string | null>;
  onShare: () => Promise<'shared' | 'copied' | 'dismissed' | 'failed'>;
  onDeleted: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const touchX = useRef<number | null>(null);
  const count = post.memories.length;
  const memory = post.memories[index];
  const name = displayNameOrFallback(post.guest.displayName);
  const comments = post.comments ?? [];
  const commentCount = post.commentCount ?? comments.length;
  const [commentFocus, setCommentFocus] = useState(0);
  const [shareLabel, setShareLabel] = useState('Share');

  async function handleShare() {
    const result = await onShare();
    if (result === 'copied') setShareLabel('Link copied');
    if (result === 'failed') setShareLabel('Try again');
    if (result === 'copied' || result === 'failed') {
      window.setTimeout(() => setShareLabel('Share'), 1800);
    }
  }

  useEffect(() => {
    closeRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') { onClose(); return; }
      if (event.key === 'ArrowRight') onNavigate((index + 1) % count);
      if (event.key === 'ArrowLeft') onNavigate((index - 1 + count) % count);
    }
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [index, count, onClose, onNavigate]);

  if (!memory) return null;
  const url = resolveMedia(memory.fileUrl ?? '');

  return (
    <div
      className="lb open"
      role="dialog"
      aria-modal="true"
      aria-label="Photo viewer"
      onTouchStart={(event) => { touchX.current = event.touches[0]?.clientX ?? null; }}
      onTouchEnd={(event) => {
        const start = touchX.current;
        touchX.current = null;
        if (start === null || count < 2) return;
        const delta = (event.changedTouches[0]?.clientX ?? start) - start;
        if (Math.abs(delta) < SWIPE_PX) return;
        onNavigate(delta < 0 ? (index + 1) % count : (index - 1 + count) % count);
      }}
    >
      <div className="lbmain">
        <SuperAdminMediaActions key={memory.id} memoryId={memory.id} onDeleted={onDeleted} />
        <a className="lb-download" href={watermarkedDownloadUrl(memory.id)} target="_blank" rel="noopener noreferrer" aria-label="Download with A and A wedding watermark"><Download /><span>Download</span></a>
        <button ref={closeRef} className="x" type="button" onClick={onClose} aria-label="Close">✕</button>
        {count > 1 && (
          <>
            <button className="nv p" type="button" onClick={() => onNavigate((index - 1 + count) % count)} aria-label="Previous">‹</button>
            <button className="nv n" type="button" onClick={() => onNavigate((index + 1) % count)} aria-label="Next">›</button>
          </>
        )}
        {memory.mediaType === 'video' ? (
          <video src={url} controls controlsList="nodownload" autoPlay playsInline onContextMenu={(event) => event.preventDefault()} />
        ) : (
          <>
            <ResponsiveMemoryImage src={memory.fileUrl ?? ''} sizes="100vw" loading="eager" alt={post.caption ?? `Photo shared by ${name}`} onContextMenu={(event) => event.preventDefault()} />
            <ImageVoicePlayer src={memory.voiceNoteUrl} />
          </>
        )}
      </div>

      <div className="lbside">
        <div className="ph lb-ph">
          <span className="av" style={{ background: avatarColorFor(post.guest.colorSeed) }} aria-hidden>
            {name.trim().slice(0, 2).toUpperCase()}
          </span>
          <div>
            <div className="pn">{name}</div>
            <div className="pm">
              <time dateTime={post.createdAt}>{postAge(post.createdAt)}</time>
              {eventTitle && <> · {eventTitle}</>}
              {' · '}
              <GlobeIcon />
            </div>
          </div>
        </div>

        {post.caption && <p className="px lb-px">{post.caption}</p>}

        {(post.reactionCount > 0 || commentCount > 0) && (
          <div className="sum">
            {post.reactionCount > 0 && (
              <FeedReactionSummary post={post} />
            )}
            <span className="r">
              {commentCount > 0 && <span>{commentCount} {commentCount === 1 ? 'comment' : 'comments'}</span>}
              <span>{index + 1} of {count}</span>
            </span>
          </div>
        )}

        <div className="acts">
          <FeedReactionControl post={post} onReact={onReact} />
          <button type="button" className="act" onClick={() => setCommentFocus((value) => value + 1)}><ChatIcon /> Comment</button>
          <button type="button" className="act" onClick={() => void handleShare()} aria-live="polite"><ShareIcon /> {shareLabel}</button>
          <a className="act" href={watermarkedDownloadUrl(memory.id)} target="_blank" rel="noopener noreferrer"><Download /> Download</a>
        </div>

        <PostComments post={post} onAddComment={onAddComment} focusSignal={commentFocus} />
      </div>
    </div>
  );
}
