import { ExternalLink, MapPin } from 'lucide-react';
import type { WeddingOverview } from '@/lib/types';

/** Gold banner with the venue name/address and a directions link. */
export function LocationStrip({ overview }: { overview: WeddingOverview }) {
  return (
    <section className="location-strip" id="location">
      <div>
        <MapPin />
        <span className="eyebrow light">The destination</span>
        <h2>{overview.venueName}</h2>
        <p>{overview.venueAddress}</p>
      </div>
      <a href={overview.mapUrl} target="_blank" rel="noreferrer">
        Open directions<ExternalLink size={18} />
      </a>
    </section>
  );
}
