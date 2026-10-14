import Link from 'next/link';
import type { GalleryItem } from '@/lib/types';
import { t, type Lang } from '@/lib/i18n';
import { GalleryCard } from './GalleryCard';

/** Photo grid; the first item is featured (larger). Approved guest uploads
 *  and admin-added media both appear here. Clicking a tile opens it full-screen. */
export function Gallery({ items, lang = 'en' }: { items: GalleryItem[]; lang?: Lang }) {
  return (
    <section className="gallery-section" id="gallery">
      <div className="section-heading light-heading">
        <span className="eyebrow light">{t(lang, 'gallery.eyebrow')}</span>
        <h2>{t(lang, 'gallery.title')}</h2>
        <Link href="/gallery" className="gallery-by-event-link">{t(lang, 'gallery.byEvent')} →</Link>
      </div>
      <div className="gallery-grid">
        {items.map((item, index) => (
          <GalleryCard key={item.id} item={item} featured={index === 0} />
        ))}
      </div>
    </section>
  );
}
