'use client';

import { useMemo, useState } from 'react';
import { CheckSquare, ImageUp, Maximize2, Square } from 'lucide-react';
import { resolveMedia } from '@/lib/config';
import { formatUploadTime } from '@/lib/format';
import { Lightbox } from '@/components/Lightbox';
import type { Item } from '@/lib/types';
import { PanelTitle } from './PanelTitle';

/**
 * Guest uploads submitted without an event tag: select several and assign
 * them all to one event in a single action, instead of editing one at a time.
 *
 * Each tile shows the guest name and the upload time because together they
 * identify one upload batch — the only grouping signal these rows carry. It is
 * not a capture time, so a batch may still span several events.
 */
export function AssignEventsPanel({ uploads, events, onAssign }: {
  uploads: Item[];
  events: Item[];
  onAssign: (uploadIds: string[], eventId: string | null) => Promise<boolean>;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [targetEventId, setTargetEventId] = useState('');
  const [busy, setBusy] = useState<'assign' | 'clear' | null>(null);
  const [showAssigned, setShowAssigned] = useState(false);
  const [zoomId, setZoomId] = useState('');

  // Event titles by id, so an already-assigned tile can say which event it
  // landed on — that is what makes a mis-assigned batch visible.
  const eventTitles = useMemo(
    () => new Map(events.map((event) => [String(event.id), String(event.title)])),
    [events],
  );

  // Assigned rows are hidden by default (this panel is for tagging untagged
  // uploads), but they have to be reachable for "clear event" to undo one.
  // Sorted newest-first here, not just relied on from GET /uploads, because
  // adjacency is what makes an upload batch readable on this screen.
  const visible = useMemo(
    () => uploads
      .filter((u) => u.status !== 'rejected' && (showAssigned || !u.eventId))
      .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? ''))),
    [uploads, showAssigned],
  );

  const zoomed = zoomId ? visible.find((u) => String(u.id) === zoomId) : undefined;

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected((current) => (current.size === visible.length ? new Set() : new Set(visible.map((u) => String(u.id)))));
  }

  // Selection is dropped when the filter changes so an action can never hit a
  // row the admin can no longer see.
  function toggleShowAssigned() {
    setShowAssigned((current) => !current);
    setSelected(new Set());
  }

  /** `eventId: null` clears the tag instead of setting one. */
  async function apply(eventId: string | null) {
    if (selected.size === 0) return;
    setBusy(eventId === null ? 'clear' : 'assign');
    try {
      if (await onAssign(Array.from(selected), eventId)) setSelected(new Set());
    } finally {
      setBusy(null);
    }
  }

  const allSelected = selected.size === visible.length && visible.length > 0;

  return (
    <section className="admin-panel" id="assign-events">
      <PanelTitle eyebrow="Manage content" title="Assign uploads to an event" icon={ImageUp} />

      <p className="panel-note">
        Times below are when the file reached the server, not when the photo was taken — guests upload
        days later, and one batch can contain several events. Use guest name plus upload time to spot a
        batch, then check the pictures before assigning.
      </p>

      <div className="assign-events-toolbar">
        <button type="button" className="btn-select-all" onClick={toggleAll} disabled={visible.length === 0}>
          {allSelected ? <CheckSquare size={16} /> : <Square size={16} />}
          {allSelected ? 'Clear selection' : 'Select all'}
        </button>
        <button type="button" className="btn-select-all" onClick={toggleShowAssigned}>
          {showAssigned ? <CheckSquare size={16} /> : <Square size={16} />}
          Show already-assigned
        </button>
        <select value={targetEventId} onChange={(e) => setTargetEventId(e.target.value)} disabled={events.length === 0}>
          <option value="">{events.length === 0 ? 'No events yet — add one in Itinerary' : 'Choose an event…'}</option>
          {events.map((event) => <option key={String(event.id)} value={String(event.id)}>{String(event.title)}</option>)}
        </select>
        <button
          type="button"
          className="primary-button"
          disabled={selected.size === 0 || !targetEventId || busy !== null}
          onClick={() => void apply(targetEventId)}
        >
          {busy === 'assign' ? 'Assigning...' : `Assign ${selected.size || ''} to event`}
        </button>
        <button
          type="button"
          className="btn-select-all"
          disabled={selected.size === 0 || busy !== null}
          onClick={() => void apply(null)}
        >
          {busy === 'clear' ? 'Clearing...' : `Clear event on ${selected.size || ''}`}
        </button>
      </div>

      {visible.length === 0 ? (
        <p className="panel-note">
          {showAssigned
            ? 'No uploads to show — everything was rejected.'
            : 'No unassigned uploads right now — everything either has an event or was rejected.'}
        </p>
      ) : (
        <div className="assign-events-grid">
          {visible.map((upload) => {
            const id = String(upload.id);
            const isVideo = String(upload.mediaType) === 'video';
            const mediaUrl = resolveMedia(String(upload.fileUrl ?? ''));
            const eventTitle = upload.eventId ? eventTitles.get(String(upload.eventId)) : '';
            const isSelected = selected.has(id);
            return (
              <div
                key={id}
                className={isSelected ? 'assign-events-item selected' : 'assign-events-item'}
                role="checkbox"
                aria-checked={isSelected}
                tabIndex={0}
                onClick={() => toggle(id)}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(id); }
                }}
              >
                {/* Purely a selection indicator — the whole tile is the hit area. */}
                <input type="checkbox" checked={isSelected} readOnly tabIndex={-1} aria-hidden style={{ pointerEvents: 'none' }} />
                {mediaUrl && (isVideo ? <video src={mediaUrl} muted preload="metadata" /> : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mediaUrl} alt={String(upload.caption ?? 'upload')} />
                ))}
                {mediaUrl && (
                  <button
                    type="button"
                    className="assign-events-zoom"
                    aria-label="Open full preview"
                    onClick={(e) => { e.stopPropagation(); setZoomId(id); }}
                  >
                    <Maximize2 size={14} />
                  </button>
                )}
                <span className="assign-events-meta">
                  <strong>{String(upload.guestName || 'Unknown guest')}</strong>
                  <span>{formatUploadTime(upload.createdAt) || 'No upload time'}</span>
                  <span>
                    {String(upload.status ?? 'pending')}
                    {eventTitle ? ` · ${eventTitle}` : ''}
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      )}

      {zoomed && (
        <Lightbox
          src={resolveMedia(String(zoomed.fileUrl ?? ''))}
          isVideo={String(zoomed.mediaType) === 'video'}
          alt={String(zoomed.caption ?? '')}
          title={String(zoomed.guestName || 'Unknown guest')}
          description={formatUploadTime(zoomed.createdAt)}
          onClose={() => setZoomId('')}
        />
      )}
    </section>
  );
}
