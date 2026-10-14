import { headers } from 'next/headers';
import { Fraunces, Plus_Jakarta_Sans } from 'next/font/google';
import '@/styles/tokens.css';
import '@/styles/feed.css';
import '@/styles/profile.css';
import { ProfileApp } from '@/components/feed/ProfileApp';
import { getEventsResult, getOverview } from '@/lib/data';

export const revalidate = 10;

const fraunces = Fraunces({ subsets: ['latin'], weight: ['600'], variable: '--font-mem-display', display: 'swap' });
const plusJakartaSans = Plus_Jakarta_Sans({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-mem-body', display: 'swap' });

function maskedAddress(value: string | null): string {
  if (!value || value === 'local-development') return 'Local device';
  const address = value.split(',')[0]?.trim().replace(/^::ffff:/, '') ?? '';
  const ipv4 = address.split('.');
  if (ipv4.length === 4) return `${ipv4[0]}.${ipv4[1]}.***.***`;
  const ipv6 = address.split(':').filter(Boolean);
  if (ipv6.length > 1) return `${ipv6.slice(0, 3).join(':')}:****`;
  return 'Private device';
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ tenant?: string }> }) {
  const { tenant } = await searchParams;
  const overview = await getOverview('en', tenant);
  const couple = [overview.brideName, overview.groomName].filter(Boolean).join(' and ');
  return { title: `${couple || 'Our wedding'} — Profile` };
}

export default async function MemoriesProfilePage({ searchParams }: { searchParams: Promise<{ tenant?: string }> }) {
  const { tenant } = await searchParams;
  const requestHeaders = await headers();
  const address = requestHeaders.get('x-forwarded-for') ?? requestHeaders.get('x-real-ip');
  const [eventsResult, overview] = await Promise.all([getEventsResult('en', tenant), getOverview('en', tenant)]);
  const coupleNames = [overview.brideName, overview.groomName].filter(Boolean).join(' and ') || 'Our wedding';

  return (
    <div className={`mem-page feed-page profile-page ${fraunces.variable} ${plusJakartaSans.variable}`}>
      <ProfileApp
        events={eventsResult.events}
        eventsFailed={eventsResult.failed}
        coupleNames={coupleNames}
        maskedAddress={maskedAddress(address)}
      />
    </div>
  );
}
