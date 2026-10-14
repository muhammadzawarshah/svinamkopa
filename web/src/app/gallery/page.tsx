import Link from 'next/link';
import { cookies } from 'next/headers';
import { ArrowLeft, ArrowRight, Play } from 'lucide-react';
import { getEvents, getApprovedUploads } from '@/lib/data';
import { resolveMedia } from '@/lib/config';
import { LANG_COOKIE, isLang, t, type Lang } from '@/lib/i18n';
import type { GuestUpload } from '@/lib/types';

export const revalidate = 10;

/** Picks one approved upload per event to use as its thumbnail. */
function coverFor(eventId: string, uploads: GuestUpload[]) {
  return uploads.find((upload) => upload.eventId === eventId);
}

/** Event picker: only events with at least one approved, tagged photo are shown. */
export default async function GalleryPickerPage({
  searchParams,
}: {
  searchParams: Promise<{ tenant?: string }>;
}) {
  // This page renders on the server, which cannot see the workspace the
  // browser remembers — so `?tenant=` has to be read and passed on, exactly as
  // /website does. Without it every customer's gallery resolved to the default
  // workspace instead of their own.
  const { tenant } = await searchParams;
  const cookieStore = await cookies();
  const cookieLang = cookieStore.get(LANG_COOKIE)?.value;
  const lang: Lang = isLang(cookieLang) ? cookieLang : 'en';

  const [events, uploads] = await Promise.all([
    getEvents(lang, tenant),
    getApprovedUploads(undefined, undefined, tenant),
  ]);
  const counts = new Map<string, number>();
  for (const upload of uploads) {
    if (!upload.eventId) continue;
    counts.set(upload.eventId, (counts.get(upload.eventId) ?? 0) + 1);
  }
  const eventsWithPhotos = events.filter((event) => (counts.get(event.id) ?? 0) > 0);

  return (
    <main className="legal-page gallery-page gallery-picker-page">
      <section className="legal-hero gallery-hero">
        <div className="gallery-hero-inner">
          <Link className="legal-back gallery-back" href="/memories"><ArrowLeft /> Back to memories</Link>
          <span className="eyebrow light">{t(lang, 'gallery.pickerEyebrow')}</span>
          <h1>{t(lang, 'gallery.pickerTitle')}</h1>
          <p>Every celebration, every guest and every memory in one beautiful collection.</p>
          <div className="gallery-hero-stats" aria-label="Gallery summary">
            <span><strong>{eventsWithPhotos.length}</strong> {eventsWithPhotos.length === 1 ? 'event' : 'events'}</span>
            <span><strong>{uploads.length}</strong> {uploads.length === 1 ? 'memory' : 'memories'}</span>
          </div>
        </div>
      </section>
      <section className="legal-content gallery-browser">
        <header className="gallery-browser-heading">
          <div>
            <span className="gallery-section-eyebrow">Event galleries</span>
            <h2>Choose a moment to explore</h2>
          </div>
          <p>Open an event to browse its approved photos and videos.</p>
        </header>
        {eventsWithPhotos.length === 0 ? (
          <div className="gallery-empty-state">
            <Play aria-hidden />
            <strong>{t(lang, 'gallery.empty')}</strong>
            <span>Approved event memories will appear here.</span>
          </div>
        ) : (
          <div className="gallery-picker-grid">
            {eventsWithPhotos.map((event) => {
              const cover = coverFor(event.id, uploads);
              const count = counts.get(event.id) ?? 0;
              const isVideo = cover?.mediaType === 'video';
              return (
                <Link key={event.id} href={`/gallery/${event.id}`} className="gallery-picker-card">
                  <span className="gallery-card-kind">{isVideo ? 'Video collection' : 'Photo collection'}</span>
                  {cover && (
                    isVideo ? (
                      <video src={resolveMedia(cover.fileUrl)} muted preload="metadata" />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={resolveMedia(cover.fileUrl)} alt={event.title} />
                    )
                  )}
                  {isVideo && <span className="gallery-play"><Play size={26} /></span>}
                  <span className="gallery-picker-caption">
                    <small>Wedding event</small>
                    <strong>{event.title}</strong>
                    <span className="gallery-card-meta">
                      <span>{count} {count === 1 ? 'memory' : 'memories'}</span>
                      <span>View gallery <ArrowRight /></span>
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
