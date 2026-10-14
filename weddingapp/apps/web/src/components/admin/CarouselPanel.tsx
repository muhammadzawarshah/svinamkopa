'use client';

import { FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { resolveMedia } from '@/lib/config';
import type { Item } from '@/lib/types';
import { PanelTitle } from './PanelTitle';
import { MediaForm } from './MediaForm';

/** Slides for the home-screen hero slider (used by the mobile app). */
export function CarouselPanel({ carousel, onUpload, onCreate, onDelete }: {
  carousel: Item[];
  onUpload: (file: File) => Promise<{ url: string }>;
  onCreate: (event: FormEvent<HTMLFormElement>) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <section className="admin-panel" id="carousel">
      <PanelTitle eyebrow="Manage content" title="🎠 Home screen slider" />
      <MediaForm type="carousel" onUpload={onUpload} onSubmit={onCreate} />
      <div className="content-records">
        {carousel.length === 0 && <p className="empty-hint">Koi slide nahi hai — upar se image add karein.</p>}
        {carousel.map((item) => (
          <article key={String(item.id)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="carousel-thumb" src={resolveMedia(String(item.imageUrl))} alt={String(item.caption ?? 'slide')} />
            <div>
              <strong>{String(item.caption || 'Untitled slide')}</strong>
              <span>Order: {String(item.sortOrder ?? 0)}</span>
            </div>
            <button aria-label="Delete" onClick={() => onDelete(String(item.id))}><Trash2 size={17} /></button>
          </article>
        ))}
      </div>
    </section>
  );
}
