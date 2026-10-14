'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { getApprovedStories } from '@/lib/data';
import { createComment, getFeed, sharePost, type FeedPost } from '@/lib/feed';
import { getReactorId, toggleReaction } from '@/lib/reactions';
import type { StoryUpload, WeddingEvent } from '@/lib/types';
import { UploadLauncherProvider } from '@/components/upload/UploadLauncher';
import { Composer } from './Composer';
import { Cover, type Contributor } from './Cover';
import { EventTabs, BottomNav, PostSkeleton } from './chrome';
import { PostCard } from './PostCard';
import { StoriesRow } from './StoriesRow';
import { StoryViewer } from './StoryViewer';
import { TopBar } from './TopBar';

const FeedLightbox = dynamic(() => import('./FeedLightbox').then((module) => module.FeedLightbox), { ssr: false });

type Viewer = { postId: string; index: number };
const PAGE_SIZE = 6;
const STORY_PAGE_SIZE = 24;

function cookieValue(name: string): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : '';
}

/**
 * Owns everything interactive on the feed: which event tab is selected, the
 * posts for it, the open lightbox, and this device's Loves.
 *
 * The first page of posts is server-rendered and handed in, so the feed is
 * readable before any JavaScript runs. Changing tab refetches from the API and
 * shows skeletons while it does.
 */
export function FeedApp({
  initialPosts,
  initialTotal,
  initialStories,
  events,
  eventsFailed = false,
  eventTitles,
  contributors,
  coupleNames,
  coverUrl,
  initialNow,
}: {
  initialPosts: FeedPost[];
  initialTotal: number;
  initialStories: StoryUpload[];
  events: WeddingEvent[];
  /** True when the events list could not be fetched from the API. */
  eventsFailed?: boolean;
  eventTitles: Record<string, string>;
  contributors: Contributor[];
  coupleNames: string;
  coverUrl?: string;
  initialNow: number;
}) {
  const [activeEvent, setActiveEvent] = useState('all');
  const [posts, setPosts] = useState(initialPosts);
  const [total, setTotal] = useState(initialTotal);
  const [nextOffset, setNextOffset] = useState(initialPosts.length);
  const [stories, setStories] = useState(initialStories);
  const [storiesHaveMore, setStoriesHaveMore] = useState(initialStories.length === STORY_PAGE_SIZE);
  const [storiesLoadingMore, setStoriesLoadingMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreFailed, setLoadMoreFailed] = useState(false);
  const [failed, setFailed] = useState(false);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [storyIndex, setStoryIndex] = useState<number | null>(null);
  const [clockNow, setClockNow] = useState(initialNow);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const loadingMoreRef = useRef(false);
  const storyLoadingMoreRef = useRef(false);
  const requestVersionRef = useRef(0);

  useEffect(() => {
    // Advance from the server snapshot by elapsed client time. The browser's
    // absolute clock may be wrong, but its elapsed delta is still suitable
    // for live relative labels after hydration has completed.
    const clientStartedAt = Date.now();
    const updateClock = () => setClockNow(initialNow + Math.max(0, Date.now() - clientStartedAt));
    const timer = window.setInterval(updateClock, 30_000);
    return () => window.clearInterval(timer);
  }, [initialNow]);

  const openStory = useCallback((index: number) => {
    // Keep the viewer mount inside the original tap/click so mobile browsers
    // allow StoryViewer to start audible playback.
    flushSync(() => setStoryIndex(index));
  }, []);

  const loadMoreStories = useCallback(async () => {
    if (storyLoadingMoreRef.current || !storiesHaveMore) return;
    storyLoadingMoreRef.current = true;
    setStoriesLoadingMore(true);
    const offset = stories.length;
    const nextStories = await getApprovedStories({ limit: STORY_PAGE_SIZE, offset });
    setStories((current) => {
      const existingIds = new Set(current.map((story) => story.id));
      const fresh = nextStories.filter((story) => !existingIds.has(story.id));
      return [...current, ...fresh];
    });
    setStoriesHaveMore(nextStories.length === STORY_PAGE_SIZE);
    storyLoadingMoreRef.current = false;
    setStoriesLoadingMore(false);
  }, [stories.length, storiesHaveMore]);

  const monogram = useMemo(() => {
    const parts = coupleNames.split(/\s+and\s+/i);
    return parts.length > 1 ? `${parts[0][0] ?? ''}&${parts[1][0] ?? ''}`.toUpperCase() : coupleNames.slice(0, 2).toUpperCase();
  }, [coupleNames]);

  // The server-rendered first page cannot read this browser's reactor id.
  // Refresh it once on mount so a saved reaction remains selected after a
  // reload instead of looking unselected and being removed by the next click.
  useEffect(() => {
    let cancelled = false;
    const requestVersion = requestVersionRef.current;
    void getFeed({ event: 'all', limit: PAGE_SIZE, reactor: getReactorId() }).then((result) => {
      if (cancelled || requestVersion !== requestVersionRef.current || !result) return;
      setPosts(result.posts);
      setTotal(result.total);
      setNextOffset(result.posts.length);
    });
    return () => { cancelled = true; };
  }, []);

  const selectEvent = useCallback(async (eventId: string) => {
    const requestVersion = ++requestVersionRef.current;
    loadingMoreRef.current = false;
    setActiveEvent(eventId);
    setLoading(true);
    setLoadingMore(false);
    setLoadMoreFailed(false);
    setFailed(false);
    const result = await getFeed({ event: eventId, limit: PAGE_SIZE, offset: 0, reactor: getReactorId() });
    if (requestVersion !== requestVersionRef.current) return;
    if (result === null) {
      setFailed(true);
      setPosts([]);
      setTotal(0);
      setNextOffset(0);
    } else {
      setPosts(result.posts);
      setTotal(result.total);
      setNextOffset(result.posts.length);
    }
    setLoading(false);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const refreshActiveFeed = useCallback(async () => {
    const requestVersion = ++requestVersionRef.current;
    const visibleLimit = Math.min(Math.max(posts.length, PAGE_SIZE), 100);
    loadingMoreRef.current = false;
    setLoadingMore(false);
    setLoadMoreFailed(false);
    const visibleStoryLimit = Math.max(stories.length, STORY_PAGE_SIZE);
    const [result, refreshedStories] = await Promise.all([
      getFeed({ event: activeEvent, limit: visibleLimit, offset: 0, reactor: getReactorId() }),
      getApprovedStories({ limit: visibleStoryLimit, offset: 0 }),
    ]);
    if (requestVersion !== requestVersionRef.current) return;
    if (result) {
      setPosts(result.posts);
      setTotal(result.total);
      setNextOffset(result.posts.length);
    }
    setStories(refreshedStories);
    setStoriesHaveMore(refreshedStories.length === visibleStoryLimit);
  }, [activeEvent, posts.length, stories.length]);

  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current || loading || failed || nextOffset >= total) return;
    const requestVersion = requestVersionRef.current;
    const offset = nextOffset;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setLoadMoreFailed(false);

    const result = await getFeed({
      event: activeEvent,
      limit: PAGE_SIZE,
      offset,
      reactor: getReactorId(),
    });
    if (requestVersion !== requestVersionRef.current) return;

    if (result === null) {
      setLoadMoreFailed(true);
    } else {
      setPosts((current) => {
        const existingIds = new Set(current.map((post) => post.id));
        const fresh = result.posts.filter((post) => !existingIds.has(post.id));
        return [...current, ...fresh];
      });
      setTotal(result.total);
      setNextOffset(result.posts.length > 0 ? offset + result.posts.length : result.total);
    }
    loadingMoreRef.current = false;
    setLoadingMore(false);
  }, [activeEvent, failed, loading, nextOffset, total]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || loading || loadingMore || loadMoreFailed || failed || posts.length === 0 || nextOffset >= total) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) void loadMore();
      },
      { rootMargin: '500px 0px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [failed, loadMore, loadMoreFailed, loading, loadingMore, nextOffset, posts.length, total]);

  /** One reaction per device per post. The write goes to the post's first
   *  memory, and the feed API aggregates it back up to the post. */
  const reactToPost = useCallback(async (post: FeedPost, emoji: string) => {
    const first = post.memories[0];
    if (!first) return;
    const id = getReactorId();
    const previousReaction = post.myReaction;
    const previousCounts = { ...(post.reactionCounts ?? {}) };
    const nextReaction = previousReaction === emoji ? null : emoji;
    const nextCounts = { ...previousCounts };
    if (previousReaction) nextCounts[previousReaction] = Math.max(0, (nextCounts[previousReaction] ?? 0) - 1);
    if (nextReaction) nextCounts[nextReaction] = (nextCounts[nextReaction] ?? 0) + 1;
    const nextCount = Object.values(nextCounts).reduce((sum, count) => sum + count, 0);

    setPosts((current) =>
      current.map((p) =>
        p.id === post.id
          ? { ...p, myReaction: nextReaction, reactionCounts: nextCounts, reactionCount: nextCount }
          : p,
      ),
    );
    const result = await toggleReaction(first.id, emoji, id);
    if (result === null) {
      setPosts((current) =>
        current.map((p) =>
          p.id === post.id
            ? { ...p, myReaction: previousReaction, reactionCounts: previousCounts, reactionCount: post.reactionCount }
            : p,
        ),
      );
    }
  }, []);

  const addComment = useCallback(async (postId: string, body: string): Promise<string | null> => {
    const guestName = cookieValue('wedding_guest_name').trim();
    if (guestName.length < 2) return 'Please sign in with your guest name before commenting.';
    const reactorId = getReactorId();
    const comment = await createComment(postId, { guestName, body, reactorId });
    if (!comment) return 'Your comment could not be posted. Please try again.';

    setPosts((current) => current.map((post) => {
      if (post.id !== postId) return post;
      const comments = [...(post.comments ?? []), comment];
      return { ...post, comments, commentCount: comments.length };
    }));
    return null;
  }, []);

  const openPost = viewer ? posts.find((post) => post.id === viewer.postId) : undefined;

  return (
    <UploadLauncherProvider events={events} eventsFailed={eventsFailed} onUploaded={() => void refreshActiveFeed()}>
      <TopBar
        monogram={monogram}
        initials="YO"
        activeSection="home"
        mobileTitle={`${coupleNames}'s Memories`}
        onUploadApproved={() => void refreshActiveFeed()}
      />

      <Cover
        coupleNames={coupleNames}
        contributors={contributors}
      />

      <EventTabs events={events} active={activeEvent} onSelect={(id) => void selectEvent(id)} />

      <div className="page">
        <main>
          <StoriesRow
            stories={stories}
            addCoverUrl={coverUrl}
            onOpenStory={openStory}
            hasMore={storiesHaveMore}
            loadingMore={storiesLoadingMore}
            onLoadMore={() => void loadMoreStories()}
          />

          <Composer initials="YO" />

          {loading ? (
            <>
              <PostSkeleton />
              <PostSkeleton />
            </>
          ) : failed ? (
            <p className="feed-note feed-error">
              <strong>The memories could not be loaded</strong>
              Please refresh the page — the wedding site is still here, this part just didn&apos;t answer.
            </p>
          ) : posts.length === 0 ? (
            <p className="feed-note">
              <strong>No memories here yet</strong>
              {activeEvent === 'all'
                ? 'Approved photos and videos from guests will appear here.'
                : 'Nothing has been shared from this event yet.'}
            </p>
          ) : (
            <>
              {posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  now={clockNow}
                  eventTitle={post.eventId ? eventTitles[post.eventId] : undefined}
                  onOpen={(index) => setViewer({ postId: post.id, index })}
                  onReact={(emoji) => void reactToPost(post, emoji)}
                  onAddComment={(body) => addComment(post.id, body)}
                  onShare={() => sharePost(post, post.eventId ? eventTitles[post.eventId] : undefined)}
                />
              ))}
              {nextOffset < total && (
                <div className="feed-load-more">
                  {loadingMore && <PostSkeleton />}
                  {loadMoreFailed && (
                    <button type="button" onClick={() => void loadMore()}>
                      Load more posts
                    </button>
                  )}
                  <div ref={sentinelRef} className="feed-load-sentinel" aria-hidden="true" />
                </div>
              )}
            </>
          )}
        </main>
      </div>

      <BottomNav active="home" />

      {openPost && viewer && (
        <FeedLightbox
          post={openPost}
          index={Math.min(viewer.index, openPost.memories.length - 1)}
          eventTitle={openPost.eventId ? eventTitles[openPost.eventId] : undefined}
          onNavigate={(index) => setViewer({ postId: openPost.id, index })}
          onClose={() => setViewer(null)}
          onReact={(emoji) => void reactToPost(openPost, emoji)}
          onAddComment={(body) => addComment(openPost.id, body)}
          onShare={() => sharePost(openPost, openPost.eventId ? eventTitles[openPost.eventId] : undefined)}
          onDeleted={() => {
            setViewer(null);
            void refreshActiveFeed();
          }}
        />
      )}

      {storyIndex !== null && stories.length > 0 && (
        <StoryViewer
          stories={stories}
          index={Math.min(storyIndex, stories.length - 1)}
          eventTitles={eventTitles}
          onNavigate={(nextIndex) => {
            setStoryIndex(nextIndex);
            if (nextIndex >= stories.length - 5) void loadMoreStories();
          }}
          onClose={() => setStoryIndex(null)}
        />
      )}
    </UploadLauncherProvider>
  );
}
