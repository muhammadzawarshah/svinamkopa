import Image from 'next/image';
import { CalendarDays, Heart, MapPin, Plane } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { TransportButton } from '@/components/home/TransportButton';
import { GiftButton } from '@/components/home/GiftButton';
import { isLocalAsset, resolveMedia } from '@/lib/config';
import { t, type Lang } from '@/lib/i18n';
import type { PaymentMethod, WeddingOverview } from '@/lib/types';

const DEFAULT_TAGLINE =
  'A celebration of two families, one journey, and every guest joining us from near and far.';

/** Uppercase first letter of a name, e.g. "Aija" → "A". */
const initial = (name: string) => (name.trim()[0] ?? '').toUpperCase();

function Botanical({ className = '' }: { className?: string }) {
  return (
    <svg className={`hero-botanical ${className}`} viewBox="0 0 180 300" fill="none" aria-hidden="true">
      <path d="M25 294C48 221 65 144 144 16M65 185L19 133M89 128L157 92M115 69L87 21" stroke="currentColor" strokeWidth="1.2" />
      <g fill="currentColor" fillOpacity=".22" stroke="currentColor" strokeWidth=".6">
        <path d="M43 242C-1 232 0 202 2 190C33 198 45 214 43 242Z" />
        <path d="M50 218C88 222 108 193 111 179C77 179 57 191 50 218Z" />
        <path d="M65 185C29 180 15 151 19 133C48 140 65 160 65 185Z" />
        <path d="M77 151C105 162 138 138 144 117C112 115 89 131 77 151Z" />
        <path d="M96 113C62 103 52 72 57 58C84 70 97 88 96 113Z" />
        <path d="M106 88C135 99 158 79 170 55C135 53 117 65 106 88Z" />
        <path d="M123 51C102 51 86 38 87 21C108 24 120 35 123 51Z" />
        <path d="M135 31C129 8 147 1 157 2C162 17 148 29 135 31Z" />
      </g>
    </svg>
  );
}

/**
 * The invitation itself: the couple's names on warm paper, with two
 * photographs pinned beside them like keepsakes.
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
  const rawPhoto = overview.heroPhotoUrl?.trim();
  const rawPhoto2 = overview.heroBackgroundUrl?.trim();
  const isLegacyDefault = !rawPhoto || rawPhoto === '/images/couple_login.jpg';
  // The fallbacks ship in this app's /public, so they stay same-origin paths
  // that next/image can resize; the couple's own photos come from the API.
  const photo = isLegacyDefault ? '/marketing/landing/hero-sage-hd.webp' : resolveMedia(rawPhoto);
  /** The second frame, when the couple gave one; otherwise a complementary picture. */
  const photo2 = !rawPhoto2 || rawPhoto2 === '/images/background.jpg'
    ? '/marketing/western-sage/detail.webp'
    : resolveMedia(rawPhoto2);

  return (
    <section className="hero">
      <SiteHeader />
      <Botanical className="hero-leaves-top" />
      <Botanical className="hero-leaves-bottom" />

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
            <Image src={photo} alt={couple} width={440} height={560} sizes="440px" priority unoptimized={!isLocalAsset(photo)} />
            <figcaption>
              <span className="hero-frame-names">{couple}</span>
              <span className="hero-frame-sub">Our adventure begins</span>
            </figcaption>
          </figure>

          <figure className="hero-frame hero-frame-b">
            <Image src={photo2} alt="" width={440} height={560} sizes="440px" unoptimized={!isLocalAsset(photo2)} />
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
