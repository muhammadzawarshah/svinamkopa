'use client';

import { Images } from 'lucide-react';
import type { FormValues } from '@/lib/admin-api';
import type { Item } from '@/lib/types';
import { PanelTitle } from './PanelTitle';
import { MediaForm } from './MediaForm';
import { BulkGalleryUpload } from './BulkGalleryUpload';
import { EditableRecord, type EditField } from './EditableRecord';
import { plainText } from '@/components/FormattedText';

/** Gallery photos/videos curated by the admins. */
export function GalleryPanel({ gallery, events, onUpload, onCreate, onBulkCreate, onUpdate, onDelete }: {
  gallery: Item[];
  events: Item[];
  onUpload: (file: File) => Promise<{ url: string; width?: number; height?: number; blurhash?: string }>;
  onCreate: (values: FormValues) => Promise<boolean>;
  onBulkCreate: (items: FormValues[], onProgress: (done: number, total: number) => void) => Promise<{ succeeded: number; failed: number }>;
  onUpdate: (id: string, values: FormValues) => void;
  onDelete: (id: string) => void;
}) {
  const galleryFields: EditField[] = [
    { name: 'title', label: 'Title' },
    { name: 'caption', label: 'Caption', hint: 'Shown under the media. Use the toolbar to style it.', type: 'rich', wide: true },
    { name: 'mediaType', label: 'Media type', type: 'select', options: [{ value: 'photo', label: 'Photo' }, { value: 'video', label: 'Video' }] },
    {
      name: 'eventId', label: 'Event', hint: "Also shows this photo in that event's memories chapter.",
      type: 'select', options: [{ value: '', label: 'No specific event' }, ...events.map((e) => ({ value: String(e.id), label: String(e.title) }))],
    },
    { name: 'mediaUrl', label: 'Media URL', hint: 'Paste a URL to change the media.', wide: true },
  ];

  return (
    <section className="admin-panel" id="gallery">
      <PanelTitle
        eyebrow="Manage content"
        title="Gallery media"
        description="Photos and videos you curate yourself. They appear on the Gallery page, separately from what guests upload — and tagging one to an event also puts it in that event's chapter in the memories album."
        icon={Images}
      />
      <MediaForm type="gallery" events={events} onUpload={onUpload} onSubmit={onCreate} />
      <BulkGalleryUpload onUpload={onUpload} onBulkCreate={onBulkCreate} />
      <div className="content-records">
        {gallery.map((item) => (
          <EditableRecord
            key={String(item.id)}
            item={item}
            fields={galleryFields}
            title={String(item.title)}
            subtitle={plainText(String(item.caption ?? ''))}
            onSave={onUpdate}
            onDelete={onDelete}
          />
        ))}
      </div>
    </section>
  );
}
