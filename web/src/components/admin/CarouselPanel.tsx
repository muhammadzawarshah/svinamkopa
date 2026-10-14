'use client';

import { GalleryHorizontalEnd } from 'lucide-react';
import { resolveMedia } from '@/lib/config';
import type { FormValues } from '@/lib/admin-api';
import type { Item } from '@/lib/types';
import { PanelTitle } from './PanelTitle';
import { MediaForm } from './MediaForm';
import { EditableRecord, type EditField } from './EditableRecord';
import { useDragReorder } from './useDragReorder';

const CAROUSEL_FIELDS: EditField[] = [
  { name: 'caption', label: 'Caption', wide: true },
  { name: 'imageUrl', label: 'Image URL', hint: 'Paste a URL to change the image.', wide: true },
  { name: 'sortOrder', label: 'Display order', type: 'number' },
];

/** Slides for the home-screen hero slider (used by the mobile app). */
export function CarouselPanel({ carousel, onUpload, onCreate, onUpdate, onDelete, onReorder }: {
  carousel: Item[];
  onUpload: (file: File) => Promise<{ url: string }>;
  onCreate: (values: FormValues) => Promise<boolean>;
  onUpdate: (id: string, values: FormValues) => void;
  onDelete: (id: string) => void;
  onReorder: (ids: string[]) => void;
}) {
  const { order, rowProps } = useDragReorder(carousel, onReorder);
  return (
    <section className="admin-panel" id="carousel">
      <PanelTitle
        eyebrow="Manage content"
        title="Home screen slider"
        description="The rotating banner at the very top of your website's home page — the first thing a guest sees. Images only, and they play in the display order below."
        icon={GalleryHorizontalEnd}
      />
      <MediaForm type="carousel" onUpload={onUpload} onSubmit={onCreate} />
      <div className="content-records">
        {order.length === 0 && <p className="empty-hint">No slides yet - add an image above.</p>}
        {order.map((item, index) => (
          <EditableRecord
            key={String(item.id)}
            item={item}
            fields={CAROUSEL_FIELDS}
            title={String(item.caption || 'Untitled slide')}
            subtitle="Drag to reorder"
            position={index + 1}
            rowProps={rowProps(index)}
            leading={
              // eslint-disable-next-line @next/next/no-img-element
              <img className="carousel-thumb" src={resolveMedia(String(item.imageUrl))} alt={String(item.caption ?? 'slide')} />
            }
            onSave={onUpdate}
            onDelete={onDelete}
          />
        ))}
      </div>
    </section>
  );
}
