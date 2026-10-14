'use client';

import type { Item } from '@/lib/types';
import { PanelTitle } from './PanelTitle';
import { GuestUploadCard } from './GuestUploadCard';

/** Moderation queue for photos/videos submitted by guests. */
export function GuestUploadsPanel({ uploads, onModerate, onDelete }: {
  uploads: Item[];
  onModerate: (id: string, status: 'approved' | 'rejected') => void;
  onDelete: (id: string) => void;
}) {
  return (
    <section className="admin-panel" id="guest-uploads">
      <PanelTitle eyebrow="Guest memories" title="📸 Guest photo & video uploads" />
      <p className="panel-note">
        Guests jo photos/videos bhejte hain woh yahan dikhte hain. Approve karne par hi website par publish honge.
      </p>
      <div className="upload-records">
        {uploads.length === 0 && <p className="empty-hint">Abhi tak koi guest upload nahi aaya.</p>}
        {uploads.map((item) => (
          <GuestUploadCard key={String(item.id)} item={item} onModerate={onModerate} onDelete={onDelete} />
        ))}
      </div>
    </section>
  );
}
