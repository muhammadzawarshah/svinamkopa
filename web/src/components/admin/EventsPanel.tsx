'use client';

import { FormEvent } from 'react';
import { CalendarDays, Plus } from 'lucide-react';
import { formToValues, type FormValues } from '@/lib/admin-api';
import type { Item } from '@/lib/types';
import { PanelTitle } from './PanelTitle';
import { Field } from './Field';
import { RichTextField } from './RichTextField';
import { FormFlash, useFlash } from './FormFlash';
import { EventRow } from './EventRow';
import { EventStreamFields } from './EventStreamFields';
import { useDragReorder } from './useDragReorder';

/** Itinerary management: add new events and edit/delete existing ones. */
export function EventsPanel({ events, onCreate, onUpdate, onDelete, onReorder, onUpload }: {
  events: Item[];
  onCreate: (values: FormValues) => Promise<boolean>;
  onUpdate: (id: string, values: FormValues) => void;
  onDelete: (id: string) => void;
  onReorder: (ids: string[]) => void;
  onUpload: (file: File) => Promise<{ url: string }>;
}) {
  const { flashing, flash } = useFlash();
  const { order, rowProps } = useDragReorder(events, onReorder);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (await onCreate(formToValues(form))) {
      form.reset();
      flash();
    }
  }

  return (
    <section className="admin-panel" id="events">
      <PanelTitle eyebrow="Manage itinerary" title="Wedding events" icon={CalendarDays} />

      {flashing ? <FormFlash /> : (
      <form className="editor-form" onSubmit={add}>
        <Field label="Event title" hint="Name of the event guests will see.">
          <input name="title" placeholder="e.g. Henna Night" required />
        </Field>
        <Field label="Day / date" hint="How the day is labelled on the itinerary.">
          <input name="eventDate" placeholder="e.g. Day 1 / 11 July" required />
        </Field>
        <Field label="Time" hint="Start time of the event.">
          <input name="eventTime" placeholder="e.g. 6:00 PM" required />
        </Field>
        <Field label="Venue" hint="Where this event takes place.">
          <input name="venue" placeholder="e.g. Garden Lawn" required />
        </Field>
        <Field label="Description" hint="Describe the event for guests. Use the toolbar to add headings, bold, links, or bullets." wide>
          <RichTextField name="description" placeholder="e.g. Traditional henna ceremony with music and dinner." rows={3} />
        </Field>
        <Field label="Display order" hint="Lower numbers show first (0 = top).">
          <input name="sortOrder" type="number" defaultValue="0" placeholder="0" />
        </Field>
        <EventStreamFields onUpload={onUpload} />
        <button className="primary-button"><Plus size={17} />Add event</button>
      </form>
      )}

      <div className="event-records">
        {order.length === 0 && <p className="empty-hint">No events yet - add one above.</p>}
        {order.map((item, index) => (
          <EventRow
            key={String(item.id)}
            item={item}
            position={index + 1}
            rowProps={rowProps(index)}
            onUpdate={onUpdate}
            onDelete={onDelete}
            onUpload={onUpload}
          />
        ))}
      </div>
    </section>
  );
}
