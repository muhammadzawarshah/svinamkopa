import Image from 'next/image';
import { resolveMedia } from '@/lib/config';
import type { GalleryItem } from '@/lib/types';

/** Photo grid; the first item is featured (larger). Approved guest uploads
 *  and admin-added media both appear here. */
export function Gallery({ items }: { items: GalleryItem[] }) {
  return (
    <section className="gallery-section" id="gallery">
      <div className="section-heading light-heading">
        <span className="eyebrow light">Stamped memories</span>
        <h2>Gallery</h2>
      </div>
      <div className="gallery-grid">
        {items.map((item, index) => (
          <figure className={index === 0 ? 'gallery-item featured' : 'gallery-item'} key={item.id}>
            <Image src={resolveMedia(item.mediaUrl)} alt={item.title} fill unoptimized />
            <figcaption>
              <h3>{item.title}</h3>
              <p>{item.caption}</p>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
