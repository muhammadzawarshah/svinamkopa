'use client';

import { useState } from 'react';
import { Check, Maximize2, Trash2, X } from 'lucide-react';
import { resolveMedia } from '@/lib/config';
import { Lightbox } from '@/components/Lightbox';
import type { Item } from '@/lib/types';

function formatBytes(bytes: number) {
  if (!bytes || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

/** One guest-submitted photo/video with a preview and approve/reject actions.
 *  Clicking the preview opens it full-screen (video plays) for review. */
export function GuestUploadCard({ item, onModerate, onDelete }: {
  item: Item;
  onModerate: (id: string, status: 'approved' | 'rejected') => void;
  onDelete: (id: string) => void;
}) {
  const [zoom, setZoom] = useState(false);
  const id = String(item.id);
  const status = String(item.status ?? 'pending');
  const isVideo = String(item.mediaType) === 'video';
  const mediaUrl = resolveMedia(String(item.fileUrl ?? ''));
  const created = item.createdAt ? new Date(String(item.createdAt)).toLocaleString() : '';

  return (
    <article className="upload-card">
      <button
        type="button"
        className="upload-card-media"
        onClick={() => mediaUrl && setZoom(true)}
        disabled={!mediaUrl}
        aria-label="Open full preview"
      >
        {mediaUrl ? (
          <>
            {isVideo ? (
              <video src={mediaUrl} preload="metadata" muted />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mediaUrl} alt={String(item.caption ?? 'upload')} />
            )}
            <span className="upload-card-zoom"><Maximize2 size={16} /></span>
          </>
        ) : (
          <span className="upload-no-preview">No preview</span>
        )}
      </button>

      <div className="upload-card-body">
        <div className="upload-card-head">
          <strong>{String(item.guestName || 'Unknown guest')}</strong>
          <span className={`upload-status ${status}`}>{status}</span>
          <span className="upload-card-type">{isVideo ? '🎥 Video' : '📷 Photo'}</span>
        </div>

        {item.caption && <p className="upload-card-caption">{String(item.caption)}</p>}

        <div className="upload-card-meta">
          <span>📄 {String(item.fileName || '—')}</span>
          <span>💾 {formatBytes(Number(item.fileSizeBytes ?? 0))}</span>
          {created && <span>🕒 {created}</span>}
          {item.moderatedBy && <span>✔️ by {String(item.moderatedBy)}</span>}
        </div>

        <div className="upload-card-actions">
          <button className="btn-approve" disabled={status === 'approved'} onClick={() => onModerate(id, 'approved')}>
            <Check size={15} />{status === 'approved' ? 'Approved' : 'Approve'}
          </button>
          <button className="btn-reject" disabled={status === 'rejected'} onClick={() => onModerate(id, 'rejected')}>
            <X size={15} />{status === 'rejected' ? 'Rejected' : 'Reject'}
          </button>
          <button className="btn-delete-text" onClick={() => onDelete(id)}>
            <Trash2 size={15} />Delete
          </button>
        </div>
      </div>

      {zoom && mediaUrl && (
        <Lightbox src={mediaUrl} isVideo={isVideo} alt={String(item.caption ?? '')} onClose={() => setZoom(false)} />
      )}
    </article>
  );
}
