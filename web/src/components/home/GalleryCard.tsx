'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Play } from 'lucide-react';
import { isLocalAsset, resolveMedia } from '@/lib/config';
import { Lightbox } from '@/components/Lightbox';
import { plainText } from '@/components/FormattedText';
import type { GalleryItem } from '@/lib/types';

/** One gallery tile; clicking opens the photo/video full-screen in a lightbox
 *  with the title and caption beside it. */
export function GalleryCard({ item, featured }: { item: GalleryItem; featured: boolean }) {
  const [open, setOpen] = useState(false);
  const src = resolveMedia(item.mediaUrl);
  const isVideo = item.mediaType === 'video';

  return (
    <figure className={featured ? 'gallery-item featured' : 'gallery-item'}>
      {isVideo ? (
        <video src={src} muted preload="metadata" />
      ) : (
        <Image
          src={src}
          alt={item.title}
          fill
          sizes={featured ? '(max-width: 900px) 100vw, 58vw' : '(max-width: 900px) 100vw, 42vw'}
          unoptimized={!isLocalAsset(src)}
        />
      )}
      {isVideo && <span className="gallery-play"><Play size={30} /></span>}
      <figcaption>
        <h3>{item.title}</h3>
        <p>{plainText(item.caption)}</p>
      </figcaption>
      <button
        type="button"
        className="gallery-open"
        aria-label={`View ${item.title}`}
        onClick={() => setOpen(true)}
      />
      {open && (
        <Lightbox
          src={src}
          isVideo={isVideo}
          alt={item.title}
          title={item.title}
          description={item.caption}
          onClose={() => setOpen(false)}
        />
      )}
    </figure>
  );
}
