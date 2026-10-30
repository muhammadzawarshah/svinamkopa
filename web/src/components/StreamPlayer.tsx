'use client';

import { useEffect, useRef, useState } from 'react';
import type Hls from 'hls.js';
import { ExternalLink, X } from 'lucide-react';
import { resolveMedia } from '@/lib/config';

type Playable = { kind: 'hls' | 'iframe' | 'video' | 'link'; src: string };

/** How long to wait before reconnecting to a live stream that is not up yet
 *  (or dropped) — the broadcaster may start after guests open the player. */
const RETRY_MS = 4000;

const VIDEO_FILE = /\.(mp4|m4v|webm|mov|ogg|ogv)(\?|#|$)/i;

/** Decides how to play a URL: HLS (.m3u8), an embed (YouTube/Vimeo), a plain
 *  video file (uploaded MP4), or — for any other web page — a link out, since
 *  a page URL can't play in a <video>. Works for live streams and recordings. */
export function resolvePlayable(raw: string): Playable {
  const url = raw.trim();
  let parsed: URL | null = null;
  try { parsed = new URL(url); } catch { /* relative path, e.g. /uploads/… */ }

  if (parsed) {
    const host = parsed.hostname.replace(/^(www|m)\./, '');
    const parts = parsed.pathname.split('/').filter(Boolean);

    if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'youtu.be') {
      const id = host === 'youtu.be'
        ? parts[0]
        : parsed.searchParams.get('v') ?? (['live', 'embed', 'shorts'].includes(parts[0]) ? parts[1] : undefined);
      if (id) return { kind: 'iframe', src: `https://www.youtube.com/embed/${id}?autoplay=1` };
      // youtube.com/channel/UC…/live — the channel's current broadcast.
      if (parts[0] === 'channel' && parts[1]) {
        return { kind: 'iframe', src: `https://www.youtube.com/embed/live_stream?channel=${parts[1]}&autoplay=1` };
      }
      return { kind: 'link', src: url }; // e.g. youtube.com/@handle/live
    }

    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      if (parts[0] === 'event' && parts[1]) return { kind: 'iframe', src: `https://vimeo.com/event/${parts[1]}/embed` };
      const [id, hash] = parts[0] === 'video' ? parts.slice(1) : parts;
      if (id && /^\d+$/.test(id)) {
        // Unlisted videos only play with their privacy hash.
        const h = parsed.searchParams.get('h') ?? (hash && /^[\da-f]+$/i.test(hash) ? hash : '');
        return { kind: 'iframe', src: `https://player.vimeo.com/video/${id}?autoplay=1${h ? `&h=${h}` : ''}` };
      }
      return { kind: 'link', src: url };
    }
  }

  if (/\.m3u8(\?|#|$)/i.test(url)) return { kind: 'hls', src: resolveMedia(url) };
  if (!parsed || VIDEO_FILE.test(parsed.pathname)) return { kind: 'video', src: resolveMedia(url) };
  return { kind: 'link', src: url };
}

/** Plays an HLS (.m3u8) source: native where supported (Safari), else hls.js.
 *  A live stream that isn't broadcasting yet, or drops, shows a waiting
 *  message and reconnects on its own instead of freezing on a black frame. */
function HlsVideo({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const retryLater = () => {
      setWaiting(true);
      clearTimeout(retry);
      retry = setTimeout(() => setAttempt((n) => n + 1), RETRY_MS);
    };
    const onPlaying = () => setWaiting(false);
    video.addEventListener('playing', onPlaying);

    let hls: Hls | undefined;
    let cancelled = false;
    const playNatively = () => {
      video.addEventListener('error', retryLater);
      video.src = src;
    };
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      playNatively();
    } else {
      // hls.js is ~500KB, so it is fetched only when a stream is opened in a
      // browser without native HLS — not with every page that has a player.
      import('hls.js').then(({ default: Hls }) => {
        if (cancelled) return;
        if (!Hls.isSupported()) return playNatively();
        hls = new Hls({ lowLatencyMode: true });
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (!data.fatal) return;
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR) hls?.recoverMediaError();
          else retryLater();
        });
        hls.loadSource(src);
        hls.attachMedia(video);
      }, retryLater);
    }

    return () => {
      cancelled = true;
      clearTimeout(retry);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('error', retryLater);
      hls?.destroy();
    };
  }, [src, attempt]);

  return (
    <>
      <video ref={ref} className="event-player-frame" controls autoPlay playsInline />
      {waiting && (
        <div className="event-player-status" role="status">
          The broadcast hasn&apos;t started yet or the connection dropped.<br />Reconnecting automatically…
        </div>
      )}
    </>
  );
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
        {playable.kind === 'link' && (
          <div className="event-player-link">
            <div className="event-player-status">
              This stream plays on its own site.
              <a href={playable.src} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Open the stream</a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
