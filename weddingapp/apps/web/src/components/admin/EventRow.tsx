'use client';

import { FormEvent, useState } from 'react';
import { CalendarDays, Clock, Edit2, MapPin, Radio, Save, Trash2, Video, X } from 'lucide-react';
import { formToValues, type FormValues } from '@/lib/admin-api';
import type { Item } from '@/lib/types';
import { EventStreamFields } from './EventStreamFields';

/** A single itinerary event that can flip between read and edit modes. */
export function EventRow({ item, onUpdate, onDelete, onUpload }: {
  item: Item;
  onUpdate: (id: string, values: FormValues) => void;
  onDelete: (id: string) => void;
  onUpload: (file: File) => Promise<{ url: string }>;
}) {
  const [editing, setEditing] = useState(false);
  const id = String(item.id);
  const live = String(item.isLive) === 'true';
  const hasStream = Boolean(String(item.streamUrl ?? '') || String(item.recordingUrl ?? ''));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onUpdate(id, formToValues(event.currentTarget));
    setEditing(false);
  }

  if (editing) {
    return (
      <form className="editor-form inline-edit" onSubmit={submit}>
        <strong className="edit-title">✏️ Edit: {String(item.title)}</strong>
        <input name="title" defaultValue={String(item.title)} placeholder="Event title" required />
        <input name="eventDate" defaultValue={String(item.eventDate)} placeholder="Day/Date" required />
        <input name="eventTime" defaultValue={String(item.eventTime)} placeholder="Time" required />
        <input name="venue" defaultValue={String(item.venue)} placeholder="Venue" required />
        <input className="wide" name="description" defaultValue={String(item.description)} placeholder="Description" required />
        <input name="sortOrder" type="number" defaultValue={Number(item.sortOrder ?? 0)} />
        <EventStreamFields
          onUpload={onUpload}
          defaults={{
            streamUrl: String(item.streamUrl ?? ''),
            recordingUrl: String(item.recordingUrl ?? ''),
            isLive: live,
          }}
        />
        <div className="edit-actions">
          <button className="primary-button" type="submit"><Save size={15} />Save changes</button>
          <button className="btn-cancel" type="button" onClick={() => setEditing(false)}><X size={15} />Cancel</button>
        </div>
      </form>
    );
  }

  return (
    <article className="event-record">
      <div className="event-record-main">
        <strong>{String(item.title)}</strong>
        <div className="event-record-meta">
          <span><CalendarDays size={12} />{String(item.eventDate)}</span>
          <span><Clock size={12} />{String(item.eventTime)}</span>
          <span><MapPin size={12} />{String(item.venue)}</span>
          {live && <span className="event-live-tag"><Radio size={12} />LIVE</span>}
          {!live && hasStream && <span><Video size={12} />Stream set</span>}
        </div>
        <p className="event-record-desc">{String(item.description)}</p>
      </div>
      <div className="event-record-actions">
        <button className="btn-edit" onClick={() => setEditing(true)}><Edit2 size={14} />Edit</button>
        <button className="btn-icon-delete" aria-label="Delete" onClick={() => onDelete(id)}><Trash2 size={15} /></button>
      </div>
    </article>
  );
}
