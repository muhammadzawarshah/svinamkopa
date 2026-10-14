import { SiteHomeLink } from '@/components/SiteHomeLink';
import { Fraunces, Plus_Jakarta_Sans } from 'next/font/google';
import '@/styles/memories-tokens.css';
import '@/styles/memories.css';
import '@/styles/tokens.css';
import { getEventsResult, getMemoriesSummary, getOverview } from '@/lib/data';
import { MemoriesPageClient } from '@/components/memories/MemoriesPageClient';
import type { WeddingConfig } from '@/lib/types';

export const revalidate = 10;

// Redesign fonts, scoped to this page only — the rest of the site keeps
// Cormorant Garamond/Montserrat from the root layout. Weights are the ones the
// token file promises: Fraunces 600, Plus Jakarta Sans 400/500/600. A weight
// not listed here renders as a synthesised fake, so keep the two in step.
const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['600'],
  variable: '--font-mem-display',
  display: 'swap',
});
const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mem-body',
  display: 'swap',
});

export default async function MemoriesPage({ searchParams }: { searchParams: Promise<{ tenant?: string }> }) {
  const { tenant } = await searchParams;
  const [overview, eventsResult, summary] = await Promise.all([
    getOverview('en', tenant),
    getEventsResult('en', tenant),
    getMemoriesSummary(tenant),
  ]);

  const config: WeddingConfig = {
    coupleNames: [overview.brideName, overview.groomName].filter(Boolean).join(' and ') || 'Our wedding',
    dateLabel: overview.weddingDate || '',
    pageTitle: 'The memory book',
  };

  return (
    <main className={`mem-page ${fraunces.variable} ${plusJakartaSans.variable}`}>
      <div className="mem-page-top">
        <SiteHomeLink className="mem-back">Back to wedding site</SiteHomeLink>
      </div>
      <MemoriesPageClient events={eventsResult.events} eventsFailed={eventsResult.failed} config={config} summary={summary} />
    </main>
  );
}
