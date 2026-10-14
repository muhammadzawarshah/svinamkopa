import { MapPin } from 'lucide-react';
import type { WeddingEvent } from '@/lib/types';
import { FormattedText } from '@/components/FormattedText';
import { t, type Lang } from '@/lib/i18n';
import { EventWatch } from '@/components/home/EventWatch';

/** Timeline of wedding events (managed from the admin "Itinerary" panel). */
export function Itinerary({ events, lang = 'en' }: { events: WeddingEvent[]; lang?: Lang }) {
  return (
    <section className="content-section" id="itinerary">
      <div className="section-heading">
        <span className="eyebrow">{t(lang, 'itinerary.eyebrow')}</span>
        <h2>{t(lang, 'itinerary.title')}</h2>
      </div>
      <div className="timeline">
        {events.map((event) => (
          <article className="event-row" key={event.id}>
            <div className="event-time">{event.eventTime}</div>
            <div>
              <span>{event.eventDate}</span>
              <h3>{event.title}</h3>
              <FormattedText text={event.description} className="event-desc" />
              <EventWatch event={event} />
            </div>
            <div className="event-venue"><MapPin size={17} />{event.venue}</div>
          </article>
        ))}
      </div>
    </section>
  );
}
