import { Hero } from '@/components/home/Hero';
import { IntroBand } from '@/components/home/IntroBand';
import { Itinerary } from '@/components/home/Itinerary';
import { ActionBand } from '@/components/home/ActionBand';
import { Gallery } from '@/components/home/Gallery';
import { FamilySection } from '@/components/home/FamilySection';
import { LocationStrip } from '@/components/home/LocationStrip';
import { GuestMemories } from '@/components/home/GuestMemories';
import { LiveBanner } from '@/components/home/LiveBanner';
import { SiteFooter } from '@/components/home/SiteFooter';
import { UploadForm } from '@/components/UploadForm';
import { ChatWidget } from '@/components/ChatWidget';
import { getEvents, getFamily, getGallery, getOverview } from '@/lib/data';

export const revalidate = 10; // Refresh content from the API every 10 seconds.

export default async function HomePage() {
  // All content is fetched from the live API in parallel.
  const [overview, events, family, gallery] = await Promise.all([
    getOverview(),
    getEvents(),
    getFamily(),
    getGallery(),
  ]);

  return (
    <main>
      <LiveBanner overview={overview} />
      <Hero overview={overview} />
      <ActionBand overview={overview} />
      <IntroBand />
      <Itinerary events={events} />
      <Gallery items={gallery} />
      <FamilySection members={family} overview={overview} />
      <LocationStrip overview={overview} />
      <GuestMemories />
      <section className="upload-section">
        <UploadForm />
      </section>
      <SiteFooter overview={overview} />
      <ChatWidget />
    </main>
  );
}
