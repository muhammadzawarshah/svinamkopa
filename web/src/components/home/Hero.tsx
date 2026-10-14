import Image from 'next/image';
import { CalendarDays, Heart, MapPin, Plane } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { TransportButton } from '@/components/home/TransportButton';
import { GiftButton } from '@/components/home/GiftButton';
import { resolveMedia } from '@/lib/config';
import { t, type Lang } from '@/lib/i18n';
import type { PaymentMethod, WeddingOverview } from '@/lib/types';

const DEFAULT_TAGLINE =
  'A celebration of two families, one journey, and every guest joining us from near and far.';

/** Uppercase first letter of a name, e.g. "Aija" → "A". */
const initial = (name: string) => (name.trim()[0] ?? '').toUpperCase();

/**
 * The invitation itself: the couple's names on warm paper, with two
 * photographs pinned beside them like keepsakes.
 *
 * The photograph is no longer a full-bleed background behind everything. It
 * used to be, and it fought the words — a scrim dark enough to read the
 * headline over was dark enough to lose the picture. Now the paper carries the
 * type and the photographs are objects on it, which is how an invitation
 * actually works.
 *
 * Every piece of content (names, eyebrow, tagline, button, photos) comes from
 * the admin "Wedding details" panel, with sensible defaults when left blank.
 */
export function Hero({ overview, paymentMethods, lang = 'en' }: { overview: WeddingOverview; paymentMethods: PaymentMethod[]; lang?: Lang }) {
  const date = overview.weddingDate?.trim();
  const venue = overview.venueName?.trim();

  const brideName = overview.brideName?.trim() || 'Aija';
  const groomName = overview.groomName?.trim() || 'Abhi';
  const couple = `${brideName} & ${groomName}`;
  const eyebrow = overview.heroEyebrow?.trim() || 'Passport Invitation';
  const tagline = overview.heroTagline?.trim() || DEFAULT_TAGLINE;
  const ctaLabel = overview.heroCtaLabel?.trim() || t(lang, 'common.beginJourney');
  const photo = resolveMedia(overview.heroPhotoUrl?.trim() || '/images/couple_login.jpg');
  /** The second frame, when the couple gave one; otherwise the same picture. */
  const photo2 = resolveMedia(overview.heroBackgroundUrl?.trim() || '') || photo;

  return (
    <section className="hero">
      <SiteHeader />

      <div className="hero-grid">
        <div className="hero-content">
          <span className="hero-eyebrow"><Plane size={13} />{eyebrow}</span>

          <h1 className="hero-title">
            {brideName} <em>&amp;</em><br />{groomName}
          </h1>

          <div className="hero-rule">
            <span /><Heart className="hero-rule-heart" size={15} fill="currentColor" /><span />
          </div>

          <p className="hero-tagline">{tagline}</p>

          {(date || venue) && (
            <div className="hero-meta">
              {date && <span><CalendarDays size={16} />{date}</span>}
              {date && venue && <i className="hero-meta-sep" />}
              {venue && <span><MapPin size={16} />{venue}</span>}
            </div>
          )}

          <div className="hero-actions">
            <a className="hero-cta" href="#itinerary"><Plane size={18} />{ctaLabel}</a>
            <TransportButton overview={overview} />
            <GiftButton methods={paymentMethods} />
          </div>
        </div>

        {/* Two frames, pinned at a tilt, with the admission stamp between them. */}
        <div className="hero-frames">
          <figure className="hero-frame hero-frame-a">
            <Image src={photo} alt={couple} width={440} height={560} priority unoptimized />
            <figcaption>
              <span className="hero-frame-names">{couple}</span>
              <span className="hero-frame-sub">Our adventure begins</span>
            </figcaption>
          </figure>

          <figure className="hero-frame hero-frame-b">
            <Image src={photo2} alt="" width={440} height={560} unoptimized />
            <figcaption>
              <span className="hero-frame-names">{couple}</span>
              <span className="hero-frame-sub">Our adventure begins</span>
            </figcaption>
          </figure>

          <div className="passport-stamp" aria-hidden="true">
            <span>{initial(brideName)} · {initial(groomName)}</span>
            <small>Admit one</small>
            <Heart size={11} fill="currentColor" />
          </div>
        </div>
      </div>
    </section>
  );
}
