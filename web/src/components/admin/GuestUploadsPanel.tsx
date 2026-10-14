'use client';

import { Camera } from 'lucide-react';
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
      <PanelTitle eyebrow="Guest memories" title="Guest photo & video uploads" icon={Camera} />
      <p className="panel-note">
        Photos and videos sent by guests appear here. They will only be published on the website after approval.
      </p>
      <div className="upload-records">
        {uploads.length === 0 && <p className="empty-hint">No guest uploads yet.</p>}
        {uploads.map((item) => (
          <GuestUploadCard key={String(item.id)} item={item} onModerate={onModerate} onDelete={onDelete} />
        ))}
      </div>
    </section>
  );
}
