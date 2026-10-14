'use client';

import { useEffect } from 'react';
import { X } from 'lucide-react';

/** Full-screen overlay that enlarges an image or plays a video. */
export function Lightbox({ src, isVideo, alt, onClose }: {
  src: string;
  isVideo: boolean;
  alt?: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  return (
    <div className="lightbox" role="dialog" aria-modal="true" onClick={onClose}>
      <button className="lightbox-close" aria-label="Close" onClick={onClose}><X size={22} /></button>
      <div className="lightbox-stage" onClick={(event) => event.stopPropagation()}>
        {isVideo ? (
          <video src={src} className="lightbox-media" controls autoPlay playsInline />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={alt ?? ''} className="lightbox-media" />
        )}
      </div>
    </div>
  );
}
