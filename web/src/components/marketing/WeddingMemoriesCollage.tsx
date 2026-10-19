'use client';

import Image from 'next/image';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';

type Memory = { src: string; alt: string; caption: string };

export function WeddingMemoriesCollage({ memories }: { memories: Memory[] }) {
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const count = memories.length;
  const move = (direction: number) => {
    setPlaying(false);
    setCurrent(index => (index + direction + count) % count);
  };

  useEffect(() => {
    if (!playing || count < 2) return;
    const timer = window.setInterval(() => setCurrent(index => (index + 1) % count), 4000);
    const pauseWhenHidden = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', pauseWhenHidden);
    };
  }, [playing, count]);

  if (!count) return null;
  const active = memories[current];

  return (
    <section className="sage-memories" aria-labelledby="memories-title">
      <div className="sage-container sage-section-heading">
        <p className="sage-eyebrow">Every picture, a little story</p>
        <h2 id="memories-title">All the moments. All the love.</h2>
        <p className="sage-description">The big celebrations and the little in-between moments, brought together.</p>
      </div>
      <div className="sage-container">
        <div className="sage-collage" role="region" aria-roledescription="carousel" aria-label="Wedding memories photo slideshow" tabIndex={0}
          onKeyDown={event => {
            if (event.altKey || event.ctrlKey || event.metaKey) return;
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
              event.preventDefault();
              move(event.key === 'ArrowLeft' ? -1 : 1);
            }
          }}>
          <div className="sage-collage-backdrop" aria-hidden="true"><Image src={active.src} alt="" fill sizes="1100px" /></div>
          <div className="sage-filmstrip sage-filmstrip-top" aria-hidden="true" />
          <div className="sage-filmstrip sage-filmstrip-bottom" aria-hidden="true" />
          {[1, 2, 3, 4, 5, 6].map((offset, position) => {
            const index = (current + offset) % count;
            const memory = memories[index];
            return <button type="button" className={`sage-memory-frame sage-memory-frame-${position + 1}`} key={position}
              aria-label={`Show ${memory.caption.toLowerCase()}`}
              onClick={() => { setCurrent(index); setPlaying(false); }}>
              <Image src={memory.src} alt="" fill sizes="(max-width: 620px) 30vw, 280px" />
            </button>;
          })}
          <figure className="sage-memory-main" aria-label={`${current + 1} of ${count}: ${active.caption}`}>
            <Image src={active.src} alt={active.alt} fill sizes="(max-width: 620px) 64vw, 540px" />
            <figcaption>{active.caption}</figcaption>
          </figure>
          <button type="button" className="sage-collage-play" aria-label={playing ? 'Pause photo slideshow' : 'Play photo slideshow'} aria-pressed={playing} onClick={() => setPlaying(value => !value)}>
            {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          </button>
          <span className="sage-petal sage-petal-1" aria-hidden="true" /><span className="sage-petal sage-petal-2" aria-hidden="true" /><span className="sage-petal sage-petal-3" aria-hidden="true" />
          <button type="button" className="sage-collage-arrow sage-collage-prev" aria-label="Previous wedding memory" onClick={() => move(-1)}><ChevronLeft aria-hidden="true" /></button>
          <button type="button" className="sage-collage-arrow sage-collage-next" aria-label="Next wedding memory" onClick={() => move(1)}><ChevronRight aria-hidden="true" /></button>
        </div>
        <div className="sage-collage-controls">
          <p className="sage-collage-status" aria-live={playing ? 'off' : 'polite'} aria-atomic="true">{active.caption} <span>{String(current + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}</span></p>
          <button type="button" className="sage-collage-toggle" onClick={() => setPlaying(value => !value)}>{playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}{playing ? 'Pause slideshow' : 'Play slideshow'}</button>
        </div>
      </div>
    </section>
  );
}
