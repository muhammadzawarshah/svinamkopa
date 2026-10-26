import { OnPageEditor } from '@/components/OnPageEditor';
import '@/styles/tokens.css';
import '@/styles/wedding-home.css';
import '@/styles/feed.css';
import { Hero } from '@/components/home/Hero';
import { IntroBand } from '@/components/home/IntroBand';
import { Itinerary } from '@/components/home/Itinerary';
import { ActionBand } from '@/components/home/ActionBand';
import { Gallery } from '@/components/home/Gallery';
import { FamilySection } from '@/components/home/FamilySection';
import { LocationStrip } from '@/components/home/LocationStrip';
import { UploadForm } from '@/components/UploadForm';
import { LiveBanner } from '@/components/home/LiveBanner';
import { SiteFooter } from '@/components/home/SiteFooter';
import { ChatWidget } from '@/components/ChatWidget';
import { getEventsResult, getFamily, getGallery, getOverview, getPaymentMethods } from '@/lib/data';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { LANG_COOKIE, isLang, type Lang } from '@/lib/i18n';

export const revalidate = 10; // Refresh content from the API every 10 seconds.

/**
 * The browser tab, and the preview card when a couple shares their link.
 * Resolved per workspace: this page serves every customer's wedding, so the
 * names have to come from the workspace being viewed rather than the build.
 */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ tenant?: string }>;
}): Promise<Metadata> {
  const { tenant } = await searchParams;
  const overview = await getOverview('en', tenant).catch(() => null);
  const couple = [overview?.brideName, overview?.groomName].filter(Boolean).join(' & ');
  return {
    title: couple || 'Wedding',
    description: couple
      ? `${couple} — celebration, schedule, venue, gallery and guest memories.`
      : 'Wedding celebration, schedule, venue, gallery and guest memories.',
  };
}

export default async function HomePage({ searchParams }: { searchParams: Promise<{ tenant?: string }> }) {
  const { tenant } = await searchParams;
  const cookieStore = await cookies();
  const cookieLang = cookieStore.get(LANG_COOKIE)?.value;
  const lang: Lang = isLang(cookieLang) ? cookieLang : 'en';

  // All content is fetched from the live API in parallel, in the chosen language.
  const [overview, eventsResult, family, gallery, paymentMethods] = await Promise.all([
    getOverview(lang, tenant),
    getEventsResult(lang, tenant),
    getFamily(lang, tenant),
    getGallery(lang, undefined, tenant),
    getPaymentMethods(lang, tenant),
  ]);

  const events = eventsResult.events;

  // Non-attending guests can browse and view memories, but the upload form is
  // hidden for them. The flag is set on login by /api/access.
  const canUpload = cookieStore.get('wedding_attending')?.value !== '0';

  return (
    <main id="top" data-wedding-edit-page="website">
      <OnPageEditor page="website" tenant={tenant} />
      <LiveBanner overview={overview} />
      <Hero overview={overview} paymentMethods={paymentMethods} lang={lang} />
      <ActionBand overview={overview} paymentMethods={paymentMethods} lang={lang} />
      <IntroBand lang={lang} weddingDate={overview.weddingDate} />
      <Itinerary events={events} lang={lang} />
      <Gallery items={gallery} lang={lang} />
      <FamilySection members={family} overview={overview} lang={lang} />
      <LocationStrip overview={overview} lang={lang} />
      {canUpload && (
        <section className="upload-section" id="memories">
          <UploadForm hasMemories={false} lang={lang} events={events} eventsFailed={eventsResult.failed} />
        </section>
      )}
      <SiteFooter overview={overview} lang={lang} />
      <ChatWidget />
    </main>
  );
}
