import { OnPageEditor } from '@/components/OnPageEditor';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { type Lang } from '@/lib/i18n';
import { langFromCookies } from '@/lib/request-lang';
import { Fraunces, Plus_Jakarta_Sans } from 'next/font/google';
import '@/styles/tokens.css';
import '@/styles/feed.css';
import { getApprovedStories, getEventsResult, getOverview } from '@/lib/data';
import { getFeed, type FeedPost } from '@/lib/feed';
import { FeedApp } from '@/components/feed/FeedApp';
import type { Contributor } from '@/components/feed/Cover';

export const revalidate = 10;

const INITIAL_POST_LIMIT = 6;
const INITIAL_STORY_LIMIT = 24;

// The same two families the reference loads: Fraunces 600 for display,
// Plus Jakarta Sans 400/500/600 for body — the weights tokens.css promises.
const fraunces = Fraunces({ subsets: ['latin'], weight: ['600'], variable: '--font-mem-display', display: 'swap' });
const plusJakartaSans = Plus_Jakarta_Sans({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-mem-body', display: 'swap' });

/**
 * The couple whose feed this is.
 *
 * Takes the workspace from the same `?tenant=` the page itself uses: calling
 * `getOverview()` with no arguments resolved the default workspace every time,
 * so every customer's memories tab carried the original couple's names.
 */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ tenant?: string }>;
}): Promise<Metadata> {
  const { tenant } = await searchParams;
  const overview = await getOverview('en', tenant).catch(() => null);
  const couple = [overview?.brideName, overview?.groomName].filter(Boolean).join(' and ');
  return {
    title: `${couple || 'Our wedding'} — Memories`,
    description: 'Photos, videos and messages shared by the guests.',
  };
}

/** Guests ordered by how many photos they have shared. */
function contributorsOf(posts: FeedPost[]): Contributor[] {
  const byName = new Map<string, Contributor>();
  for (const post of posts) {
    const existing = byName.get(post.guest.displayName);
    if (existing) existing.photos += post.memories.length;
    else byName.set(post.guest.displayName, { name: post.guest.displayName, colorSeed: post.guest.colorSeed, photos: post.memories.length });
  }
  return [...byName.values()].sort((a, b) => b.photos - a.photos || a.name.localeCompare(b.name));
}

/**
 * The memory feed. Approved post uploads are assembled by the API at request
 * time, while approved Story uploads arrive as their own independent stream.
 *
 * The first page of posts, the events, and everything the cover needs
 * are fetched here so the feed is readable before any JavaScript runs;
 * `FeedApp` takes over for tabs, the lightbox and reactions.
 *
 * The previous chapter-per-event page is untouched at /memories/chapters.
 */
export default async function MemoriesFeedPage({ searchParams }: { searchParams: Promise<{ tenant?: string }> }) {
  const { tenant } = await searchParams;
  const lang: Lang = langFromCookies(await cookies());
  const [feed, stories, eventsResult, overview] = await Promise.all([
    getFeed({ event: 'all', limit: INITIAL_POST_LIMIT, tenant, lang }),
    getApprovedStories({ limit: INITIAL_STORY_LIMIT, offset: 0 }, tenant),
    getEventsResult(undefined, tenant),
    getOverview(undefined, tenant),
  ]);

  const posts = feed?.posts ?? [];
  const events = eventsResult.events;
  const eventTitles = Object.fromEntries(events.map((event) => [event.id, event.title]));
  const coupleNames = [overview.brideName, overview.groomName].filter(Boolean).join(' and ') || 'Our wedding';
  // One server timestamp is serialized with the feed. Client hydration uses
  // this exact value instead of independently reading a possibly-skewed
  // device clock while React is matching the server HTML.
  // A server component renders once per request, so this is one fixed timestamp, not a value that changes between renders.
  // eslint-disable-next-line react-hooks/purity
  const initialNow = Date.now();
  // Keep the existing image used by the Add Story tile independent from the
  // memories hero, whose background is intentionally static.
  const coverUrl = overview.memoriesCoverUrl || posts[0]?.memories[0]?.fileUrl || undefined;

  return (
    <div className={`mem-page feed-page ${fraunces.variable} ${plusJakartaSans.variable}`} data-wedding-edit-page="memories">
      <OnPageEditor page="memories" tenant={tenant} />
      <FeedApp
        initialPosts={posts}
        initialTotal={feed?.total ?? posts.length}
        initialStories={stories}
        events={events}
        eventsFailed={eventsResult.failed}
        eventTitles={eventTitles}
        contributors={contributorsOf(posts)}
        coupleNames={coupleNames}
        coverUrl={coverUrl ?? undefined}
        initialNow={initialNow}
      />
    </div>
  );
}
