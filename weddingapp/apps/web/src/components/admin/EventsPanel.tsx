'use client';

import { FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { formToValues, type FormValues } from '@/lib/admin-api';
import type { Item } from '@/lib/types';
import { PanelTitle } from './PanelTitle';
import { EventRow } from './EventRow';
import { EventStreamFields } from './EventStreamFields';

/** Itinerary management: add new events and edit/delete existing ones. */
export function EventsPanel({ events, onCreate, onUpdate, onDelete, onUpload }: {
  events: Item[];
  onCreate: (values: FormValues) => void;
  onUpdate: (id: string, values: FormValues) => void;
  onDelete: (id: string) => void;
  onUpload: (file: File) => Promise<{ url: string }>;
}) {
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    onCreate(formToValues(form));
    form.reset();
  }

  return (
    <section className="admin-panel" id="events">
      <PanelTitle eyebrow="Manage itinerary" title="📅 Wedding events" />

      <form className="editor-form" onSubmit={add}>
        <input name="title" placeholder="Event title e.g. Mehndi Night" required />
        <input name="eventDate" placeholder="Day/Date e.g. Day 1 / 11 July" required />
        <input name="eventTime" placeholder="Time e.g. 6:00 PM" required />
        <input name="venue" placeholder="Venue name" required />
        <input className="wide" name="description" placeholder="Short description of this event" required />
        <input name="sortOrder" type="number" defaultValue="0" placeholder="Order (0 = first)" />
        <EventStreamFields onUpload={onUpload} />
        <button className="primary-button"><Plus size={17} />Add event</button>
      </form>

      <div className="event-records">
        {events.length === 0 && <p className="empty-hint">Koi event nahi hai — upar se add karein.</p>}
        {events.map((item) => (
          <EventRow key={String(item.id)} item={item} onUpdate={onUpdate} onDelete={onDelete} onUpload={onUpload} />
        ))}
      </div>
    </section>
  );
}
