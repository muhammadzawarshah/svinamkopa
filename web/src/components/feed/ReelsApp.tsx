'use client';

import Link from 'next/link';
import { Download, Play, Volume2, VolumeX, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { UploadLauncherProvider } from '@/components/upload/UploadLauncher';
import { resolveMedia, resolveVideoPoster } from '@/lib/config';
import { watermarkedDownloadUrl } from '@/lib/download-media';
import { createComment, getFeed, type FeedMemory, type FeedPost, type ShareResult } from '@/lib/feed';
import { avatarColorFor, displayNameOrFallback } from '@/lib/memory-model';
import { getReactorId, toggleReaction } from '@/lib/reactions';
import type { WeddingEvent } from '@/lib/types';
import { BottomNav } from './chrome';
import { ChatIcon, ShareIcon } from './icons';
import { FeedReactionControl, PostComments } from './PostCard';
import { TopBar } from './TopBar';
import { SuperAdminMediaActions } from './SuperAdminMediaActions';

type Reel = { post: FeedPost; memory: FeedMemory };
const POST_PAGE_SIZE = 8;

function videoReels(posts: FeedPost[]): Reel[] {
  return posts.flatMap((post) => post.memories
    .filter((memory) => memory.mediaType === 'video' && resolveMedia(memory.fileUrl ?? ''))
    .map((memory) => ({ post, memory })));
}

function cookieValue(name: string): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : '';
}

/** The reel a shared link points at, e.g. `#reel-<memory id>`. */
function reelIdFromHash(): string {
  if (typeof window === 'undefined') return '';
  const match = window.location.hash.match(/^#reel-(.+)$/);
  return match ? decodeURIComponent(match[1]) : '';
}

async function shareReel(post: FeedPost, memoryId: string, eventTitle?: string): Promise<ShareResult> {
  const url = `${window.location.origin}${window.location.pathname}#reel-${memoryId}`;
  const data = {
    title: eventTitle ? `${eventTitle} wedding reel` : 'Wedding reel',
    text: post.caption ?? `A video shared by ${post.guest.displayName}`,
    url,
  };
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(data);
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'dismissed';
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    const field = document.createElement('textarea');
    field.value = url;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    const copied = document.execCommand('copy');
    field.remove();
    return copied ? 'copied' : 'failed';
  }
}

export function ReelsApp({
  initialPosts,
  initialTotal,
  events,
  eventsFailed,
  eventTitles,
  coupleNames,
}: {
  initialPosts: FeedPost[];
  initialTotal: number;
  events: WeddingEvent[];
  eventsFailed: boolean;
  eventTitles: Record<string, string>;
  coupleNames: string;
}) {
  const initialReels = useMemo(() => videoReels(initialPosts), [initialPosts]);
  const [posts, setPosts] = useState(initialPosts);
  const [totalPosts, setTotalPosts] = useState(initialTotal);
  const [nextPostOffset, setNextPostOffset] = useState(initialPosts.length);
  const [activeId, setActiveId] = useState(initialReels[0]?.memory.id ?? '');
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState<Record<string, boolean>>({});
  const [commentsOpen, setCommentsOpen] = useState<string | null>(null);
  const [commentFocus, setCommentFocus] = useState(0);
  const [shareLabels, setShareLabels] = useState<Record<string, string>>({});
  /** A shared reel that still has to be paged in and scrolled to. */
  const pendingReelRef = useRef(reelIdFromHash());
  const containerRef = useRef<HTMLElement>(null);
  const progressBarsRef = useRef(new Map<string, HTMLSpanElement>());
  const loadingMoreRef = useRef(false);
  const reels = useMemo(() => videoReels(posts), [posts]);
  const reelKey = reels.map(({ memory }) => memory.id).join('|');
  const activeReelIndex = reels.findIndex(({ memory }) => memory.id === activeId);
  const monogram = useMemo(() => {
    const parts = coupleNames.split(/\s+and\s+/i);
    return parts.length > 1 ? `${parts[0][0] ?? ''}&${parts[1][0] ?? ''}`.toUpperCase() : coupleNames.slice(0, 2).toUpperCase();
  }, [coupleNames]);

  const refreshReels = useCallback(async () => {
    const visibleLimit = Math.max(posts.length, POST_PAGE_SIZE);
    const result = await getFeed({ event: 'all', limit: visibleLimit, reactor: getReactorId() });
    if (result) {
      setPosts(result.posts);
      setTotalPosts(result.total);
      setNextPostOffset(result.posts.length);
      const refreshedReels = videoReels(result.posts);
      setActiveId((current) => refreshedReels.some(({ memory }) => memory.id === current)
        ? current
        : (refreshedReels[0]?.memory.id ?? ''));
    }
  }, [posts.length]);

  useEffect(() => {
    let cancelled = false;
    void getFeed({ event: 'all', limit: POST_PAGE_SIZE, reactor: getReactorId() }).then((result) => {
      if (!cancelled && result) {
        setPosts(result.posts);
        setTotalPosts(result.total);
        setNextPostOffset(result.posts.length);
        setActiveId((current) => current || videoReels(result.posts)[0]?.memory.id || '');
      }
    });
    return () => { cancelled = true; };
  }, []);

  const loadMorePosts = useCallback(async () => {
    if (loadingMoreRef.current || nextPostOffset >= totalPosts) return;
    loadingMoreRef.current = true;
    const result = await getFeed({
      event: 'all',
      limit: POST_PAGE_SIZE,
      offset: nextPostOffset,
      reactor: getReactorId(),
    });
    if (result) {
      setPosts((current) => {
        const ids = new Set(current.map((post) => post.id));
        return [...current, ...result.posts.filter((post) => !ids.has(post.id))];
      });
      setTotalPosts(result.total);
      setNextPostOffset(result.posts.length > 0 ? nextPostOffset + result.posts.length : result.total);
      setActiveId((current) => current || videoReels(result.posts)[0]?.memory.id || '');
    }
    loadingMoreRef.current = false;
  }, [nextPostOffset, totalPosts]);

  useEffect(() => {
    if (nextPostOffset >= totalPosts) return;
    if (reels.length !== 0 && activeReelIndex < reels.length - 3) return;
    const timer = window.setTimeout(() => void loadMorePosts(), 0);
    return () => window.clearTimeout(timer);
  }, [activeReelIndex, loadMorePosts, nextPostOffset, reels.length, totalPosts]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      const id = (visible?.target as HTMLElement | undefined)?.dataset.reelId;
      if (id) setActiveId(id);
    }, { root, threshold: [0.55, 0.75, 0.95] });
    root.querySelectorAll<HTMLElement>('[data-reel-id]').forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [reelKey]);

  // Lands a shared link on the reel it points at. Every reel keeps its slot in
  // the scroller whether or not its video is mounted, so scrolling the slot
  // into view is enough: the observer above then makes it the active reel. A
  // shared reel is often past the first page of posts, so keep paging until it
  // arrives and stop once the feed is exhausted without it.
  useEffect(() => {
    const pending = pendingReelRef.current;
    if (!pending) return;
    const target = containerRef.current?.querySelector<HTMLElement>(`[data-reel-id="${CSS.escape(pending)}"]`);
    if (target) {
      pendingReelRef.current = '';
      target.scrollIntoView({ block: 'start', behavior: 'auto' });
      return;
    }
    if (nextPostOffset >= totalPosts) {
      pendingReelRef.current = '';
      return;
    }
    const timer = window.setTimeout(() => void loadMorePosts(), 0);
    return () => window.clearTimeout(timer);
  }, [loadMorePosts, nextPostOffset, reelKey, totalPosts]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    root.querySelectorAll<HTMLVideoElement>('video[data-reel-video]').forEach((video) => {
      video.muted = muted;
      if (video.dataset.reelVideo === activeId) {
        void video.play().catch(() => undefined);
      } else {
        video.pause();
        if (video.currentTime !== 0) video.currentTime = 0;
        const reelId = video.dataset.reelVideo;
        if (reelId) {
          const progressBar = progressBarsRef.current.get(reelId);
          if (progressBar) progressBar.style.transform = 'scaleX(0)';
        }
      }
    });
  }, [activeId, muted, reelKey]);

  const reactToPost = useCallback(async (post: FeedPost, emoji: string) => {
    const first = post.memories[0];
    if (!first) return;
    const previousReaction = post.myReaction;
    const previousCounts = { ...(post.reactionCounts ?? {}) };
    const nextReaction = previousReaction === emoji ? null : emoji;
    const nextCounts = { ...previousCounts };
    if (previousReaction) nextCounts[previousReaction] = Math.max(0, (nextCounts[previousReaction] ?? 0) - 1);
    if (nextReaction) nextCounts[nextReaction] = (nextCounts[nextReaction] ?? 0) + 1;
    const nextCount = Object.values(nextCounts).reduce((sum, count) => sum + count, 0);
    setPosts((current) => current.map((item) => item.id === post.id
      ? { ...item, myReaction: nextReaction, reactionCounts: nextCounts, reactionCount: nextCount }
      : item));
    const result = await toggleReaction(first.id, emoji, getReactorId());
    if (result === null) {
      setPosts((current) => current.map((item) => item.id === post.id
        ? { ...item, myReaction: previousReaction, reactionCounts: previousCounts, reactionCount: post.reactionCount }
        : item));
    }
  }, []);

  const addComment = useCallback(async (postId: string, body: string): Promise<string | null> => {
    const guestName = cookieValue('wedding_guest_name').trim();
    if (guestName.length < 2) return 'Please sign in with your guest name before commenting.';
    const comment = await createComment(postId, { guestName, body, reactorId: getReactorId() });
    if (!comment) return 'Your comment could not be posted. Please try again.';
    setPosts((current) => current.map((post) => {
      if (post.id !== postId) return post;
      const comments = [...(post.comments ?? []), comment];
      return { ...post, comments, commentCount: comments.length };
    }));
    return null;
  }, []);

  function togglePlayback(event: MouseEvent<HTMLButtonElement>, memoryId: string) {
    const video = event.currentTarget.querySelector('video');
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => undefined);
      setPaused((current) => ({ ...current, [memoryId]: false }));
    } else {
      video.pause();
      setPaused((current) => ({ ...current, [memoryId]: true }));
    }
  }

  async function handleShare(post: FeedPost, memoryId: string, eventTitle?: string) {
    const result = await shareReel(post, memoryId, eventTitle);
    if (result !== 'copied' && result !== 'failed') return;
    setShareLabels((current) => ({ ...current, [memoryId]: result === 'copied' ? 'Copied' : 'Retry' }));
    window.setTimeout(() => setShareLabels((current) => ({ ...current, [memoryId]: 'Share' })), 1800);
  }

  return (
    <UploadLauncherProvider events={events} eventsFailed={eventsFailed} onUploaded={() => void refreshReels()}>
      <TopBar monogram={monogram} initials="YO" activeSection="reels" onUploadApproved={() => void refreshReels()} />

      <main className="reels-shell" ref={containerRef} aria-label="Wedding video reels">
        {reels.length === 0 ? (
          <div className="reels-empty">
            <Play aria-hidden />
            <h1>No reels yet</h1>
            <p>Approved guest videos will appear here.</p>
            <Link href="/memories">Back to memories</Link>
          </div>
        ) : reels.map(({ post, memory }, index) => {
          const mounted = Math.abs(index - Math.max(0, activeReelIndex)) <= 1;
          if (!mounted) {
            return (
              <article className="reel-item" id={`reel-${memory.id}`} data-reel-id={memory.id} key={memory.id} aria-label={`Wedding reel ${index + 1}`}>
                <div className="reel-stage reel-stage-placeholder" aria-hidden />
              </article>
            );
          }
          const name = displayNameOrFallback(post.guest.displayName);
          const eventTitle = post.eventId ? eventTitles[post.eventId] : undefined;
          const commentsVisible = commentsOpen === memory.id;
          return (
            <article className="reel-item" id={`reel-${memory.id}`} data-reel-id={memory.id} key={memory.id}>
              <div className="reel-stage">
                <button
                  type="button"
                  className="reel-video-surface"
                  aria-label={paused[memory.id] ? 'Play video' : 'Pause video'}
                  onClick={(event) => togglePlayback(event, memory.id)}
                >
                  <video
                    src={resolveMedia(memory.fileUrl ?? '')}
                    poster={resolveVideoPoster(memory.fileUrl)}
                    data-reel-video={memory.id}
                    muted={muted}
                    loop
                    playsInline
                    controlsList="nodownload"
                    onContextMenu={(event) => event.preventDefault()}
                    preload={memory.id === activeId ? 'auto' : index === activeReelIndex + 1 ? 'metadata' : 'none'}
                    onPlay={() => setPaused((current) => ({ ...current, [memory.id]: false }))}
                    onPause={() => setPaused((current) => ({ ...current, [memory.id]: true }))}
                    onTimeUpdate={(event) => {
                      const video = event.currentTarget;
                      const nextProgress = Number.isFinite(video.duration) && video.duration > 0
                        ? video.currentTime / video.duration
                        : 0;
                      const progressBar = progressBarsRef.current.get(memory.id);
                      if (progressBar) progressBar.style.transform = `scaleX(${Math.min(1, Math.max(0, nextProgress))})`;
                    }}
                  />
                  {paused[memory.id] && <span className="reel-play-state" aria-hidden><Play /></span>}
                </button>

                <div className="reel-shade" aria-hidden />
                <div className="reel-progress" aria-hidden>
                  <span
                    ref={(node) => {
                      if (node) progressBarsRef.current.set(memory.id, node);
                      else progressBarsRef.current.delete(memory.id);
                    }}
                  />
                </div>
                <SuperAdminMediaActions memoryId={memory.id} onDeleted={() => void refreshReels()} />
                <div className="reel-copy">
                  <span className="av" style={{ background: avatarColorFor(post.guest.colorSeed) }} aria-hidden>
                    {name.slice(0, 2).toUpperCase()}
                  </span>
                  <div>
                    <strong>{name}</strong>
                    {eventTitle && <span>{eventTitle}</span>}
                    {post.caption && <p>{post.caption}</p>}
                  </div>
                </div>

                <div className="reel-actions">
                  <div className="reel-action-group">
                    <FeedReactionControl post={post} onReact={(emoji) => void reactToPost(post, emoji)} />
                    <span>{post.reactionCount || 'React'}</span>
                  </div>
                  <button
                    type="button"
                    className="reel-action"
                    aria-label="View comments"
                    onClick={() => {
                      setCommentsOpen((current) => current === memory.id ? null : memory.id);
                      setCommentFocus((current) => current + 1);
                    }}
                  >
                    <span><ChatIcon /></span>
                    <small>{post.commentCount || 'Comment'}</small>
                  </button>
                  <button type="button" className="reel-action" aria-label="Share reel" onClick={() => void handleShare(post, memory.id, eventTitle)}>
                    <span><ShareIcon /></span>
                    <small>{shareLabels[memory.id] ?? 'Share'}</small>
                  </button>
                  <a className="reel-action" href={watermarkedDownloadUrl(memory.id)} target="_blank" rel="noopener noreferrer" aria-label="Download reel with A and A wedding watermark">
                    <span><Download /></span>
                    <small>Download</small>
                  </a>
                  <button type="button" className="reel-action reel-sound" aria-label={muted ? 'Turn sound on' : 'Mute video'} onClick={() => setMuted((value) => !value)}>
                    <span>{muted ? <VolumeX /> : <Volume2 />}</span>
                    <small>{muted ? 'Muted' : 'Sound'}</small>
                  </button>
                </div>

                {commentsVisible && (
                  <aside className="reel-comments-panel" aria-label="Comments">
                    <header>
                      <strong>Comments</strong>
                      <button type="button" aria-label="Close comments" onClick={() => setCommentsOpen(null)}><X /></button>
                    </header>
                    <PostComments post={post} onAddComment={(body) => addComment(post.id, body)} focusSignal={commentFocus} />
                  </aside>
                )}
              </div>
            </article>
          );
        })}
      </main>

      <BottomNav active="reels" />
    </UploadLauncherProvider>
  );
}
