'use client';

import { useEffect, useRef } from 'react';
import Hls from 'hls.js';
import { X } from 'lucide-react';
import { resolveMedia } from '@/lib/config';

type Playable = { kind: 'hls' | 'iframe' | 'video'; src: string };

/** Decides how to play a URL: HLS (.m3u8), an embed (YouTube/Vimeo), or a
 *  plain video file (uploaded MP4). Works for live streams and recordings. */
function resolvePlayable(url: string): Playable {
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|live\/|embed\/|shorts\/)|youtu\.be\/)([\w-]+)/);
  if (yt) return { kind: 'iframe', src: `https://www.youtube.com/embed/${yt[1]}?autoplay=1` };

  const vimeo = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeo) return { kind: 'iframe', src: `https://player.vimeo.com/video/${vimeo[1]}?autoplay=1` };

  if (/\.m3u8(\?|$)/i.test(url)) return { kind: 'hls', src: resolveMedia(url) };
  return { kind: 'video', src: resolveMedia(url) };
}

/** Plays an HLS (.m3u8) source: native where supported (Safari), else hls.js. */
function HlsVideo({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = src;
      return;
    }
    if (Hls.isSupported()) {
      const hls = new Hls({ lowLatencyMode: true });
      hls.loadSource(src);
      hls.attachMedia(video);
      return () => hls.destroy();
    }
    video.src = src; // last-resort
  }, [src]);

  return <video ref={ref} className="event-player-frame" controls autoPlay playsInline />;
}

/** Full-screen modal that plays any stream/recording URL. */
export function StreamPlayer({ url, title, onClose }: {
  url: string;
  title?: string;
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

  const playable = resolvePlayable(url);

  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={title ?? 'Live stream'} onClick={onClose}>
      <button className="lightbox-close" aria-label="Close" onClick={onClose}><X size={22} /></button>
      <div className="event-player-stage" onClick={(event) => event.stopPropagation()}>
        {playable.kind === 'iframe' && (
          <iframe
            className="event-player-frame"
            src={playable.src}
            title={title ?? 'Live stream'}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        )}
        {playable.kind === 'hls' && <HlsVideo src={playable.src} />}
        {playable.kind === 'video' && (
          <video className="event-player-frame" src={playable.src} controls autoPlay playsInline />
        )}
      </div>
    </div>
  );
}
