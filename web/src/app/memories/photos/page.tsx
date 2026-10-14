import { Fraunces, Plus_Jakarta_Sans } from 'next/font/google';
import '@/styles/tokens.css';
import '@/styles/feed.css';
import '@/styles/image-scroller.css';
import { ImageScrollerApp } from '@/components/feed/ImageScrollerApp';
import { getEventsResult, getOverview } from '@/lib/data';
import { getFeed } from '@/lib/feed';
import { cookies } from 'next/headers';
import { LANG_COOKIE, isLang, type Lang } from '@/lib/i18n';

export const revalidate = 10;
const INITIAL_POST_LIMIT = 8;

const fraunces = Fraunces({ subsets: ['latin'], weight: ['600'], variable: '--font-mem-display', display: 'swap' });
const plusJakartaSans = Plus_Jakarta_Sans({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-mem-body', display: 'swap' });

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ tenant?: string }> }) {
  const { tenant } = await searchParams;
  const overview = await getOverview('en', tenant);
  const couple = [overview.brideName, overview.groomName].filter(Boolean).join(' and ');
  return { title: `${couple || 'Our wedding'} — Photos` };
}

export default async function MemoriesPhotosPage({ searchParams }: { searchParams: Promise<{ tenant?: string }> }) {
  const { tenant } = await searchParams;
  const cookieLang = (await cookies()).get(LANG_COOKIE)?.value;
  const lang: Lang = isLang(cookieLang) ? cookieLang : 'en';
  const [feed, eventsResult, overview] = await Promise.all([
    getFeed({ event: 'all', limit: INITIAL_POST_LIMIT, tenant, lang }),
    getEventsResult('en', tenant),
    getOverview('en', tenant),
  ]);
  const coupleNames = [overview.brideName, overview.groomName].filter(Boolean).join(' and ') || 'Our wedding';
  const eventTitles = Object.fromEntries(eventsResult.events.map((event) => [event.id, event.title]));

  return (
    <div className={`mem-page feed-page images-page ${fraunces.variable} ${plusJakartaSans.variable}`}>
      <ImageScrollerApp
        initialPosts={feed?.posts ?? []}
        initialTotal={feed?.total ?? feed?.posts.length ?? 0}
        events={eventsResult.events}
        eventsFailed={eventsResult.failed}
        eventTitles={eventTitles}
        coupleNames={coupleNames}
      />
    </div>
  );
}
