import { ExternalLink, Globe, MapPin } from 'lucide-react';
import type { WeddingOverview } from '@/lib/types';
import { t, type Lang } from '@/lib/i18n';

/** Gold banner with the venue name/address, a directions link, and the venue's
 *  own website link when the couple has set one. */
export function LocationStrip({ overview, lang = 'en' }: { overview: WeddingOverview; lang?: Lang }) {
  const venueUrl = overview.venueUrl?.trim();
  return (
    <section className="location-strip" id="location">
      <div>
        <MapPin />
        <span className="eyebrow light">{t(lang, 'location.eyebrow')}</span>
        {overview.venueName?.trim() && <h2>{overview.venueName}</h2>}
        {overview.venueAddress?.trim() && <p>{overview.venueAddress}</p>}
      </div>
      <div className="location-links">
        <a href={overview.mapUrl} target="_blank" rel="noreferrer">
          {t(lang, 'location.directions')}<ExternalLink size={18} />
        </a>
        {venueUrl && (
          <a href={venueUrl} target="_blank" rel="noreferrer">
            <Globe size={17} />{t(lang, 'location.venueSite')}
          </a>
        )}
      </div>
    </section>
  );
}
