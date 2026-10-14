'use client';

import { FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import type { Item } from '@/lib/types';
import { PanelTitle } from './PanelTitle';
import { MediaForm } from './MediaForm';

/** Gallery photos/videos curated by the admins. */
export function GalleryPanel({ gallery, onUpload, onCreate, onDelete }: {
  gallery: Item[];
  onUpload: (file: File) => Promise<{ url: string }>;
  onCreate: (event: FormEvent<HTMLFormElement>) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <section className="admin-panel" id="gallery">
      <PanelTitle eyebrow="Manage content" title="🖼️ Gallery media" />
      <MediaForm type="gallery" onUpload={onUpload} onSubmit={onCreate} />
      <div className="content-records">
        {gallery.map((item) => (
          <article key={String(item.id)}>
            <div>
              <strong>{String(item.title)}</strong>
              <span>{String(item.caption)}</span>
            </div>
            <button aria-label="Delete" onClick={() => onDelete(String(item.id))}><Trash2 size={17} /></button>
          </article>
        ))}
      </div>
    </section>
  );
}
