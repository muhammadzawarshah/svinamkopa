'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { FormattedText } from '@/components/FormattedText';

/**
 * Full-screen overlay for an image or video. Pass `images` (2+) for an
 * iPhone-style gallery: a large main image with a thumbnail strip below to
 * switch between photos. `title`/`description` show in a panel beside the media.
 */
export function Lightbox({ src, isVideo, alt, title, description, images, justify, reactions, onClose }: {
  src: string;
  isVideo: boolean;
  alt?: string;
  title?: string;
  description?: string;
  images?: string[];
  /** Justify the description text (used for longer family bios). */
  justify?: boolean;
  /** Optional slot below the text (e.g. the memory reaction bar). */
  reactions?: ReactNode;
  onClose: () => void;
}) {
  const gallery = !isVideo && Array.isArray(images) && images.length > 1;
  const [active, setActive] = useState(0);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const hasInfo = Boolean((title ?? '').trim() || (description ?? '').trim() || reactions);

  const media = isVideo ? (
    <video src={src} className="lightbox-media" controls autoPlay playsInline />
  ) : gallery ? (
    <div className="lightbox-gallery">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={images![active]} alt={alt ?? ''} className="lightbox-media" />
      <div className="lightbox-thumbs">
        {images!.map((img, index) => (
          <button
            key={`${img}-${index}`}
            type="button"
            className={index === active ? 'active' : undefined}
            aria-label={`Photo ${index + 1}`}
            onClick={() => setActive(index)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img} alt="" />
          </button>
        ))}
      </div>
    </div>
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt ?? ''} className="lightbox-media" />
  );

  return (
    <div className="lightbox" role="dialog" aria-modal="true" onClick={onClose}>
      <button className="lightbox-close" aria-label="Close" onClick={onClose}><X size={22} /></button>
      <div
        className={hasInfo ? 'lightbox-stage with-info' : 'lightbox-stage'}
        onClick={(event) => event.stopPropagation()}
      >
        {media}
        {hasInfo && (
          <aside className="lightbox-info">
            {(title ?? '').trim() && <h3>{title}</h3>}
            {(description ?? '').trim() && <FormattedText text={description!} className={justify ? 'lightbox-desc justify' : 'lightbox-desc'} />}
            {reactions}
          </aside>
        )}
      </div>
    </div>
  );
}
