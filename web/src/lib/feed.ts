import { API_URL, tenantHeaders } from './config';

/** One photo or video inside a post. `width`/`height` are null until the
 *  server-side backfill has run over that row — the grid falls back to 4:3. */
export type FeedMemory = {
  id: string;
  fileUrl: string | null;
  width: number | null;
  height: number | null;
  blurhash: string | null;
  mediaType: string;
  voiceNoteUrl: string | null;
};

export type FeedComment = {
  id: string;
  postId: string;
  guest: { displayName: string; colorSeed: number };
  body: string;
  createdAt: string;
};

/** What one guest sent in one go, assembled by the API at request time. `id`
 *  is the first memory's id, so it is stable across requests and usable in a
 *  URL without anything being stored. */
export type FeedPost = {
  id: string;
  guest: { displayName: string; colorSeed: number };
  eventId: string | null;
  caption: string | null;
  createdAt: string;
  status: 'approved' | 'pending';
  memories: FeedMemory[];
  reactionCount: number;
  reactionCounts: Record<string, number>;
  myReaction: string | null;
  commentCount: number;
  comments: FeedComment[];
};

export type FeedResponse = { posts: FeedPost[]; total: number; window: number };

/**
 * Returns null when the feed could not be fetched, which is not the same as an
 * empty feed: one is our fault and the page has to say so, the other is just a
 * wedding whose guests haven't posted yet.
 */
export async function getFeed(params: {
  event?: string;
  limit?: number;
  offset?: number;
  reactor?: string;
  tenant?: string;
  /** Captions come back in this language; English is the source. */
  lang?: string;
} = {}): Promise<FeedResponse | null> {
  const query = new URLSearchParams();
  if (params.event) query.set('event', params.event);
  if (params.limit !== undefined) query.set('limit', String(params.limit));
  if (params.offset !== undefined) query.set('offset', String(params.offset));
  if (params.reactor) query.set('reactor', params.reactor);
  if (params.lang && params.lang !== 'en') query.set('lang', params.lang);
  const suffix = query.toString();
  try {
    // Server-rendered public feed snapshots may be reused briefly. Any request
    // carrying this device's reactor id stays live and private so reaction
    // state can never leak between guests or appear stale after an action.
    const requestCache = params.reactor
      ? { cache: 'no-store' as const }
      : { next: { revalidate: 5 } };
    const res = await fetch(`${API_URL}/uploads/feed${suffix ? `?${suffix}` : ''}`, {
      ...requestCache,
      headers: tenantHeaders(params.tenant),
    });
    if (!res.ok) return null;
    return (await res.json()) as FeedResponse;
  } catch {
    return null;
  }
}

export async function createComment(postId: string, input: {
  guestName: string;
  body: string;
  reactorId: string;
}): Promise<FeedComment | null> {
  try {
    const res = await fetch(`${API_URL}/uploads/${encodeURIComponent(postId)}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...tenantHeaders() },
      body: JSON.stringify(input),
    });
    if (!res.ok) return null;
    return (await res.json()) as FeedComment;
  } catch {
    return null;
  }
}

export type ShareResult = 'shared' | 'copied' | 'dismissed' | 'failed';

/** Shares a stable anchor to this post. Phones use the native share sheet;
 * browsers without one copy the same link to the clipboard. */
export async function sharePost(post: FeedPost, eventTitle?: string): Promise<ShareResult> {
  if (typeof window === 'undefined') return 'failed';
  const url = `${window.location.origin}${window.location.pathname}#memory-post-${post.id}`;
  const data = {
    title: eventTitle ? `${eventTitle} wedding memory` : 'Wedding memory',
    text: post.caption ?? `A memory shared by ${post.guest.displayName}`,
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

/** Feed-style age: "just now", "14m", "3h", "2d", then a date. */
export function postAge(iso: string, now: number = Date.now()): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return '';
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)}d`;
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(then));
}
