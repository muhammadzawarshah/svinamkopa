import { MapPin } from 'lucide-react';
import type { WeddingEvent } from '@/lib/types';
import { EventWatch } from '@/components/home/EventWatch';

/** Timeline of wedding events (managed from the admin "Itinerary" panel). */
export function Itinerary({ events }: { events: WeddingEvent[] }) {
  return (
    <section className="content-section" id="itinerary">
      <div className="section-heading">
        <span className="eyebrow">Travel schedule</span>
        <h2>Wedding itinerary</h2>
      </div>
      <div className="timeline">
        {events.map((event, index) => (
          <article className="event-row" key={event.id}>
            <div className="event-number">0{index + 1}</div>
            <div>
              <span>{event.eventDate} · {event.eventTime}</span>
              <h3>{event.title}</h3>
              <p>{event.description}</p>
              <EventWatch event={event} />
            </div>
            <div className="event-venue"><MapPin size={17} />{event.venue}</div>
          </article>
        ))}
      </div>
    </section>
  );
}
