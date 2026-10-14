'use client';

import { Download, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UploadLauncherProvider } from '@/components/upload/UploadLauncher';
import { ImageVoicePlayer } from '@/components/media/ImageVoicePlayer';
import { ResponsiveMemoryImage } from '@/components/media/ResponsiveMemoryImage';
import { resolveMedia } from '@/lib/config';
import { watermarkedDownloadUrl } from '@/lib/download-media';
import { createComment, getFeed, type FeedMemory, type FeedPost, type ShareResult } from '@/lib/feed';
import { displayNameOrFallback } from '@/lib/memory-model';
import { getReactorId, toggleReaction } from '@/lib/reactions';
import type { WeddingEvent } from '@/lib/types';
import { BottomNav } from './chrome';
import { ChatIcon, ShareIcon } from './icons';
import { FeedReactionControl, PostComments } from './PostCard';
import { TopBar } from './TopBar';
import { SuperAdminMediaActions } from './SuperAdminMediaActions';

type ImageMemory = { post: FeedPost; memory: FeedMemory };
const POST_PAGE_SIZE = 8;

function approvedImages(posts: FeedPost[]): ImageMemory[] {
  return posts.flatMap((post) => post.memories
    .filter((memory) => memory.mediaType !== 'video' && resolveMedia(memory.fileUrl ?? ''))
    .map((memory) => ({ post, memory })));
}

function cookieValue(name: string): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : '';
}

async function shareImage(post: FeedPost, memoryId: string, eventTitle?: string): Promise<ShareResult> {
  const url = `${window.location.origin}${window.location.pathname}#photo-${memoryId}`;
  const data = {
    title: eventTitle ? `${eventTitle} wedding photo` : 'Wedding photo',
    text: post.caption ?? `A photo shared by ${post.guest.displayName}`,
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

export function ImageScrollerApp({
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
  const [posts, setPosts] = useState(initialPosts);
  const [totalPosts, setTotalPosts] = useState(initialTotal);
  const [nextPostOffset, setNextPostOffset] = useState(initialPosts.length);
  const [commentsOpen, setCommentsOpen] = useState<string | null>(null);
  const [commentFocus, setCommentFocus] = useState(0);
  const [shareLabels, setShareLabels] = useState<Record<string, string>>({});
  const images = useMemo(() => approvedImages(posts), [posts]);
  const [activeVoiceId, setActiveVoiceId] = useState<string | null>(() => approvedImages(initialPosts)[0]?.memory.id ?? null);
  const loadingMoreRef = useRef(false);
  const activeImageIndex = images.findIndex(({ memory }) => memory.id === activeVoiceId);
  const monogram = useMemo(() => {
    const parts = coupleNames.split(/\s+and\s+/i);
    return parts.length > 1 ? `${parts[0][0] ?? ''}&${parts[1][0] ?? ''}`.toUpperCase() : coupleNames.slice(0, 2).toUpperCase();
  }, [coupleNames]);

  const refreshImages = useCallback(async () => {
    const visibleLimit = Math.max(posts.length, POST_PAGE_SIZE);
    const result = await getFeed({ event: 'all', limit: visibleLimit, reactor: getReactorId() });
    if (result) {
      setPosts(result.posts);
      setTotalPosts(result.total);
      setNextPostOffset(result.posts.length);
      const refreshedImages = approvedImages(result.posts);
      setActiveVoiceId((current) => refreshedImages.some(({ memory }) => memory.id === current)
        ? current
        : (refreshedImages[0]?.memory.id ?? null));
    }
  }, [posts.length]);

  useEffect(() => {
    let cancelled = false;
    void getFeed({ event: 'all', limit: POST_PAGE_SIZE, reactor: getReactorId() }).then((result) => {
      if (!cancelled && result) {
        setPosts(result.posts);
        setTotalPosts(result.total);
        setNextPostOffset(result.posts.length);
        setActiveVoiceId((current) => current ?? approvedImages(result.posts)[0]?.memory.id ?? null);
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
      setActiveVoiceId((current) => current ?? approvedImages(result.posts)[0]?.memory.id ?? null);
    }
    loadingMoreRef.current = false;
  }, [nextPostOffset, totalPosts]);

  useEffect(() => {
    if (nextPostOffset >= totalPosts) return;
    if (images.length !== 0 && activeImageIndex < images.length - 4) return;
    const timer = window.setTimeout(() => void loadMorePosts(), 0);
    return () => window.clearTimeout(timer);
  }, [activeImageIndex, images.length, loadMorePosts, nextPostOffset, totalPosts]);

  useEffect(() => {
    if (images.length === 0) return;
    const cards = Array.from(document.querySelectorAll<HTMLElement>('.image-scroll-item[id^=photo-]'));
    const observer = new IntersectionObserver((entries) => {
      const active = entries
        .filter((entry) => entry.isIntersecting)
        .sort((left, right) => right.intersectionRatio - left.intersectionRatio)[0];
      const id = active?.target.id.replace('photo-', '');
      if (id) setActiveVoiceId(id);
    }, { threshold: [0.55, 0.75, 0.95] });
    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [images]);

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

  async function handleShare(post: FeedPost, memoryId: string, eventTitle?: string) {
    const result = await shareImage(post, memoryId, eventTitle);
    if (result !== 'copied' && result !== 'failed') return;
    setShareLabels((current) => ({ ...current, [memoryId]: result === 'copied' ? 'Copied' : 'Retry' }));
    window.setTimeout(() => setShareLabels((current) => ({ ...current, [memoryId]: 'Share' })), 1800);
  }

  return (
    <UploadLauncherProvider events={events} eventsFailed={eventsFailed} onUploaded={() => void refreshImages()}>
      <TopBar monogram={monogram} initials="YO" activeSection="photos" onUploadApproved={() => void refreshImages()} />

      <main className="image-scroll-track" aria-label="Wedding photos">
        {images.length === 0 ? (
          <div className="image-gallery-empty">
            <strong>No photos here yet</strong>
            <span>Approved guest photos will appear here.</span>
          </div>
        ) : (
          images.map(({ post, memory }, index) => {
            const mounted = Math.abs(index - Math.max(0, activeImageIndex)) <= 2;
            if (!mounted) {
              return (
                <article className="image-scroll-item" id={`photo-${memory.id}`} key={memory.id} aria-label={`Wedding photo ${index + 1}`}>
                  <div className="image-scroll-media image-scroll-placeholder" aria-hidden />
                </article>
              );
            }
            const name = displayNameOrFallback(post.guest.displayName);
            const eventTitle = post.eventId ? eventTitles[post.eventId] : undefined;
            const commentsVisible = commentsOpen === memory.id;
            return (
              <article className="image-scroll-item" id={`photo-${memory.id}`} key={memory.id}>
                <div className="image-scroll-media">
                  <div className="image-scroll-backdrop" aria-hidden />
                  <ResponsiveMemoryImage
                    className="image-scroll-photo"
                    src={memory.fileUrl ?? ''}
                    sizes="100vw"
                    alt={post.caption ?? `Photo shared by ${name}`}
                    draggable={false}
                    onContextMenu={(event) => event.preventDefault()}
                    loading={index === 0 ? 'eager' : 'lazy'}
                  />
                  <ImageVoicePlayer src={memory.voiceNoteUrl} active={activeVoiceId === memory.id} />
                  <SuperAdminMediaActions memoryId={memory.id} onDeleted={() => void refreshImages()} />
                </div>
                <div className="image-scroll-copy">
                  <strong>{name}</strong>
                  {eventTitle && <span>{eventTitle}</span>}
                  {post.caption && <p>{post.caption}</p>}
                </div>
                <div className="image-scroll-actions">
                  <div className="image-scroll-action-group">
                    <FeedReactionControl post={post} onReact={(emoji) => void reactToPost(post, emoji)} />
                    <span>{post.reactionCount || 'React'}</span>
                  </div>
                  <button
                    type="button"
                    className="image-scroll-action"
                    aria-label="View comments"
                    onClick={() => {
                      setCommentsOpen((current) => current === memory.id ? null : memory.id);
                      setCommentFocus((current) => current + 1);
                    }}
                  >
                    <span><ChatIcon /></span>
                    <small>{post.commentCount || 'Comment'}</small>
                  </button>
                  <button type="button" className="image-scroll-action" aria-label="Share photo" onClick={() => void handleShare(post, memory.id, eventTitle)}>
                    <span><ShareIcon /></span>
                    <small>{shareLabels[memory.id] ?? 'Share'}</small>
                  </button>
                  <a className="image-scroll-action" href={watermarkedDownloadUrl(memory.id)} target="_blank" rel="noopener noreferrer" aria-label="Download photo with A and A wedding watermark">
                    <span><Download /></span>
                    <small>Download</small>
                  </a>
                </div>
                <span className="image-scroll-count" aria-hidden>{index + 1} / {images.length}</span>

                {commentsVisible && (
                  <aside className="image-comments-panel" aria-label="Comments">
                    <header>
                      <strong>Comments</strong>
                      <button type="button" aria-label="Close comments" onClick={() => setCommentsOpen(null)}><X /></button>
                    </header>
                    <PostComments post={post} onAddComment={(body) => addComment(post.id, body)} focusSignal={commentFocus} />
                  </aside>
                )}
              </article>
            );
          })
        )}
      </main>

      <BottomNav active="photos" />
    </UploadLauncherProvider>
  );
}
