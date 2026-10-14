'use client';

import { type FormEvent, useEffect, useRef, useState } from 'react';
import { postAge, type FeedPost } from '@/lib/feed';
import { avatarColorFor, displayNameOrFallback } from '@/lib/memory-model';
import { REACTIONS, REACTION_NAMES } from '@/lib/reactions';
import { ChatIcon, GlobeIcon, HeartIcon, ShareIcon } from './icons';
import { PhotoCollage } from './PhotoCollage';

/**
 * One post, matching the reference's `.card`: header, caption, collage,
 * reaction summary, action bar, comments.
 *
 * A post with no caption renders no caption element. A guest whose name never
 * made it into the upload renders as "A guest".
 *
 * Reactions are aggregated per device. Comments are persisted against the
 * grouped post id, while Share uses the browser share sheet or a permalink.
 */
export function PostCard({
  post,
  now,
  eventTitle,
  onOpen,
  onReact,
  onAddComment,
  onShare,
}: {
  post: FeedPost;
  now: number;
  eventTitle?: string;
  onOpen: (index: number) => void;
  onReact: (emoji: string) => void;
  onAddComment: (body: string) => Promise<string | null>;
  onShare: () => Promise<'shared' | 'copied' | 'dismissed' | 'failed'>;
}) {
  const name = displayNameOrFallback(post.guest.displayName);
  const initials = name.trim().slice(0, 2).toUpperCase();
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

  return (
    <article className="card" id={`memory-post-${post.id}`}>
      <div className="ph">
        <span className="av" style={{ background: avatarColorFor(post.guest.colorSeed) }} aria-hidden>
          {initials}
        </span>
        <div>
          <div className="pn">{name}</div>
          <div className="pm">
            <time dateTime={post.createdAt}>{postAge(post.createdAt, now)}</time>
            {eventTitle && <> · {eventTitle}</>}
            {' · '}
            <GlobeIcon />
          </div>
        </div>
      </div>

      {post.caption && <p className="px">{post.caption}</p>}

      <PhotoCollage memories={post.memories} alt={post.caption ?? `Photo shared by ${name}`} onOpen={onOpen} />

      {(post.reactionCount > 0 || commentCount > 0) && (
        <div className="sum">
          {post.reactionCount > 0 && (
            <FeedReactionSummary post={post} />
          )}
          {commentCount > 0 && <span className="r"><span>{commentCount} {commentCount === 1 ? 'comment' : 'comments'}</span></span>}
        </div>
      )}

      <div className="acts">
        <FeedReactionControl post={post} onReact={onReact} />
        <button type="button" className="act" onClick={() => setCommentFocus((value) => value + 1)}>
          <ChatIcon /> Comment
        </button>
        <button type="button" className="act" onClick={() => void handleShare()} aria-live="polite">
          <ShareIcon /> {shareLabel}
        </button>
      </div>

      <PostComments post={post} now={now} onAddComment={onAddComment} focusSignal={commentFocus} />
    </article>
  );
}

export function FeedReactionSummary({ post }: { post: FeedPost }) {
  const counts = post.reactionCounts ?? {};
  const shown = REACTIONS.filter((emoji) => (counts[emoji] ?? 0) > 0).slice(0, 3);
  return (
    <>
      <span className="rx">
        {(shown.length ? shown : ['❤️']).map((emoji) => <span className="rx-emoji" key={emoji}>{emoji}</span>)}
      </span>
      <b>{post.reactionCount}</b>
    </>
  );
}

export function FeedReactionControl({ post, onReact }: { post: FeedPost; onReact: (emoji: string) => void }) {
  const [open, setOpen] = useState(false);
  const controlRef = useRef<HTMLDivElement>(null);
  const selected = post.myReaction;
  const selectedName = selected ? (REACTION_NAMES[selected] ?? 'reaction') : '';

  useEffect(() => {
    if (!open) return;
    function closeOnOutside(event: PointerEvent) {
      if (!controlRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('pointerdown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <div className="feed-reaction-control" ref={controlRef}>
      <button
        type="button"
        className={selected ? 'act like on' : 'act like'}
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-pressed={Boolean(selected)}
      >
        {selected ? <span className="selected-reaction" aria-hidden>{selected}</span> : <HeartIcon />}
        {selected ? selectedName.charAt(0).toUpperCase() + selectedName.slice(1) : 'React'}
      </button>
      {open && (
        <div className="feed-reaction-picker" role="menu" aria-label="Choose a reaction">
          {REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              role="menuitemradio"
              aria-checked={selected === emoji}
              aria-label={`React ${REACTION_NAMES[emoji] ?? emoji}`}
              className={selected === emoji ? 'active' : undefined}
              onClick={() => { onReact(emoji); setOpen(false); }}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function PostComments({
  post,
  now,
  onAddComment,
  focusSignal,
}: {
  post: FeedPost;
  now?: number;
  onAddComment: (body: string) => Promise<string | null>;
  focusSignal: number;
}) {
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const comments = post.comments ?? [];

  useEffect(() => {
    if (focusSignal > 0) inputRef.current?.focus();
  }, [focusSignal]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = body.trim();
    if (!value || submitting) return;
    setSubmitting(true);
    setError('');
    const submitError = await onAddComment(value);
    setSubmitting(false);
    if (submitError) {
      setError(submitError);
      return;
    }
    setBody('');
  }

  return (
    <div className="cms">
      {comments.map((comment) => {
        const commentName = displayNameOrFallback(comment.guest.displayName);
        return (
          <div className="cm" key={comment.id}>
            <span className="av" style={{ background: avatarColorFor(comment.guest.colorSeed) }} aria-hidden>
              {commentName.slice(0, 2).toUpperCase()}
            </span>
            <div className="bub">
              <b>{commentName}</b>
              <p>{comment.body}</p>
              <time dateTime={comment.createdAt}>{postAge(comment.createdAt, now)}</time>
            </div>
          </div>
        );
      })}
      <form className="cbox" onSubmit={submit}>
        <span className="av" style={{ background: avatarColorFor(post.guest.colorSeed + 1) }} aria-hidden>YO</span>
        <div className="comment-entry">
          <input
            ref={inputRef}
            className="f"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={600}
            placeholder="Write a comment..."
            aria-label="Write a comment"
          />
          {error && <span className="comment-error" role="alert">{error}</span>}
        </div>
        <button className="comment-send" type="submit" disabled={!body.trim() || submitting}>
          {submitting ? 'Posting...' : 'Post'}
        </button>
      </form>
    </div>
  );
}
