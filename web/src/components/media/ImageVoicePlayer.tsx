'use client';

import { Pause, Play, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { resolveMedia } from '@/lib/config';

/** Plays the optional voice note only while its image is the active viewer. */
export function ImageVoicePlayer({ src, active = true, className = '' }: {
  src?: string | null;
  active?: boolean;
  className?: string;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const url = src ? resolveMedia(src) : '';

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !url) return;
    if (!active) {
      audio.pause();
      audio.currentTime = 0;
      return;
    }

    audio.currentTime = 0;
    const request = audio.play();
    if (request !== undefined) {
      void request
        .then(() => { setPlaying(true); setBlocked(false); })
        .catch(() => { setPlaying(false); setBlocked(true); });
    }
    return () => {
      audio.pause();
      audio.currentTime = 0;
    };
  }, [active, url]);

  if (!url) return null;

  function toggle() {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      setPlaying(false);
      return;
    }
    void audio.play()
      .then(() => { setPlaying(true); setBlocked(false); })
      .catch(() => setBlocked(true));
  }

  const label = playing ? 'Pause voice note' : 'Play voice note';
  return (
    <div className={`image-voice-player ${className}`.trim()}>
      <audio
        ref={audioRef}
        src={url}
        loop
        preload={'metadata'}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => { setPlaying(false); setBlocked(true); }}
      />
      <button
        type={'button'}
        onPointerDown={(event) => event.stopPropagation()}
        onPointerUp={(event) => event.stopPropagation()}
        onClick={(event) => { event.stopPropagation(); toggle(); }}
        aria-label={label}
        title={label}
      >
        {playing ? <Pause /> : <Play />}
        <span>{blocked ? 'Play voice' : playing ? 'Pause voice' : 'Play voice'}</span>
        <Volume2 className={'image-voice-mark'} aria-hidden />
      </button>
    </div>
  );
}
