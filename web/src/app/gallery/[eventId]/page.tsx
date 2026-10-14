import Link from 'next/link';
import { cookies } from 'next/headers';
import { ArrowLeft, ChevronLeft, ChevronRight, Images } from 'lucide-react';
import { notFound } from 'next/navigation';
import { getEvents, getApprovedUploads } from '@/lib/data';
import { LANG_COOKIE, isLang, t, type Lang } from '@/lib/i18n';
import { SwipeDeck } from '@/components/gallery/SwipeDeck';

export const revalidate = 10;

export default async function EventGalleryPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ tenant?: string }>;
}) {
  const { eventId } = await params;
  // Same as the picker: server-rendered, so the workspace comes from the URL.
  const { tenant } = await searchParams;
  const cookieStore = await cookies();
  const cookieLang = cookieStore.get(LANG_COOKIE)?.value;
  const lang: Lang = isLang(cookieLang) ? cookieLang : 'en';

  const [events, uploads] = await Promise.all([
    getEvents(lang, tenant),
    getApprovedUploads(eventId, undefined, tenant),
  ]);
  const event = events.find((e) => e.id === eventId);
  if (!event) notFound();

  return (
    <main className="legal-page gallery-page gallery-event-page">
      <section className="legal-hero gallery-hero gallery-event-hero">
        <div className="gallery-hero-inner">
          <Link className="legal-back gallery-back" href="/gallery"><ArrowLeft /> {t(lang, 'gallery.backToEvents')}</Link>
          <span className="eyebrow light">Wedding event gallery</span>
          <h1>{event.title}</h1>
          <p>{uploads.length} approved {uploads.length === 1 ? 'memory' : 'memories'} shared from this celebration.</p>
        </div>
      </section>
      <section className="legal-content swipe-content gallery-deck-content">
        {uploads.length === 0 ? (
          <div className="gallery-empty-state">
            <Images aria-hidden />
            <strong>{t(lang, 'gallery.empty')}</strong>
            <span>Approved event memories will appear here.</span>
          </div>
        ) : (
          <div className="gallery-deck-shell">
            <div className="gallery-swipe-guide" aria-label="Gallery controls">
              <span><ChevronLeft /> Previous</span>
              <strong>Swipe or tap</strong>
              <span>Next <ChevronRight /></span>
            </div>
            <SwipeDeck uploads={uploads} lang={lang} />
          </div>
        )}
      </section>
    </main>
  );
}
