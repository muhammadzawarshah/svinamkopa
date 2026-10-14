import Image from 'next/image';
import { CalendarDays, Gift, MapPin, Plane } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { TransportButton } from '@/components/home/TransportButton';
import type { WeddingOverview } from '@/lib/types';

/** Full-screen hero: couple's names, a framed couple photo, date/venue, CTA. */
export function Hero({ overview }: { overview: WeddingOverview }) {
  const date = overview.weddingDate?.trim();
  const venue = overview.venueName?.trim();

  return (
    <section className="hero">
      <SiteHeader />
      <Image
        src="/images/background.jpg"
        alt="Aija and Abhi wedding"
        fill
        priority
        className="hero-image"
      />
      <div className="hero-shade" />

      <div className="hero-content">
        <span className="hero-eyebrow"><Plane size={13} />Passport Invitation</span>
        <h1 className="hero-title">Aija <em>&</em> Abhi</h1>
        <div className="hero-rule">
          <span /><span className="hero-rule-dot" /><span />
        </div>
        <p className="hero-tagline">
          A celebration of two families, one journey, and every guest joining us from near and far.
        </p>

        {(date || venue) && (
          <div className="hero-meta">
            {date && <span><CalendarDays size={16} />{date}</span>}
            {date && venue && <i className="hero-meta-sep" />}
            {venue && <span><MapPin size={16} />{venue}</span>}
          </div>
        )}

        <div className="hero-actions">
          <a className="hero-cta" href="#itinerary"><Plane size={18} />Begin the journey</a>
          <TransportButton />
          {overview.giftUrl?.trim() && (
            <a className="hero-pill" href={overview.giftUrl} target="_blank" rel="noreferrer">
              <Gift size={17} />Send Gift
            </a>
          )}
        </div>
      </div>

      {/* Framed couple photo (shown on wide screens) with an overlapping stamp. */}
      <div className="hero-photo">
        <Image
          src="/images/couple_login.jpg"
          alt="Aija and Abhi"
          width={440}
          height={560}
          priority
          className="hero-photo-img"
        />
        <span className="hero-photo-tag">Aija &amp; Abhi</span>
        <div className="passport-stamp">
          <span>A · A</span>
          <small>Admit one</small>
        </div>
      </div>

      <a className="hero-scroll" href="#itinerary" aria-label="Scroll to itinerary">
        <span className="hero-scroll-dot" />
      </a>
    </section>
  );
}
