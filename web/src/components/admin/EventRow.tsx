'use client';

import { FormEvent, useState } from 'react';
import { CalendarDays, Clock, Edit2, GripVertical, MapPin, Radio, Save, Trash2, Video, X } from 'lucide-react';
import { formToValues, type FormValues } from '@/lib/admin-api';
import type { Item } from '@/lib/types';
import { plainText } from '@/components/FormattedText';
import { Field } from './Field';
import { RichTextField } from './RichTextField';
import { EventStreamFields } from './EventStreamFields';
import type { RowProps } from './useDragReorder';

/** A single itinerary event that can flip between read and edit modes. */
export function EventRow({ item, position, rowProps, onUpdate, onDelete, onUpload }: {
  item: Item;
  position?: number;
  rowProps?: RowProps;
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
        <strong className="edit-title"><Edit2 size={15} />Edit: {String(item.title)}</strong>
        <Field label="Event title" hint="Name of the event guests will see.">
          <input name="title" defaultValue={String(item.title)} placeholder="e.g. Henna Night" required />
        </Field>
        <Field label="Day / date" hint="How the day is labelled on the itinerary.">
          <input name="eventDate" defaultValue={String(item.eventDate)} placeholder="e.g. Day 1 / 11 July" required />
        </Field>
        <Field label="Time" hint="Start time of the event.">
          <input name="eventTime" defaultValue={String(item.eventTime)} placeholder="e.g. 6:00 PM" required />
        </Field>
        <Field label="Venue" hint="Where this event takes place.">
          <input name="venue" defaultValue={String(item.venue)} placeholder="e.g. Garden Lawn" required />
        </Field>
        <Field label="Description" hint="Describe the event for guests. Use the toolbar to add headings, bold, links, or bullets." wide>
          <RichTextField name="description" defaultValue={String(item.description)} placeholder="Short description" rows={3} />
        </Field>
        <Field label="Display order" hint="Lower numbers show first (0 = top).">
          <input name="sortOrder" type="number" defaultValue={Number(item.sortOrder ?? 0)} />
        </Field>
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
    <article className="event-record reorderable" {...rowProps}>
      {position != null && (
        <span className="record-pos" title="Drag to change the itinerary order">
          <GripVertical size={15} />{position}
        </span>
      )}
      <div className="event-record-main">
        <strong>{String(item.title)}</strong>
        <div className="event-record-meta">
          <span><CalendarDays size={12} />{String(item.eventDate)}</span>
          <span><Clock size={12} />{String(item.eventTime)}</span>
          <span><MapPin size={12} />{String(item.venue)}</span>
          {live && <span className="event-live-tag"><Radio size={12} />LIVE</span>}
          {!live && hasStream && <span><Video size={12} />Stream set</span>}
        </div>
        <p className="event-record-desc">{plainText(String(item.description))}</p>
      </div>
      <div className="event-record-actions">
        <button className="btn-edit" onClick={() => setEditing(true)}><Edit2 size={14} />Edit</button>
        <button className="btn-icon-delete" aria-label="Delete" onClick={() => onDelete(id)}><Trash2 size={15} /></button>
      </div>
    </article>
  );
}
