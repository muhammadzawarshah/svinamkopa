import { Heart } from 'lucide-react';
import { t, type Lang } from '@/lib/i18n';

/** Whole days from today until the wedding, or null once it has happened. */
function daysUntil(weddingDate?: string | null): number | null {
  if (!weddingDate?.trim()) return null;
  const target = new Date(weddingDate.trim());
  if (Number.isNaN(target.getTime())) return null;
  const day = 24 * 60 * 60 * 1000;
  const today = new Date();
  const left = Math.ceil(
    (Date.UTC(target.getFullYear(), target.getMonth(), target.getDate())
      - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / day,
  );
  return left > 0 ? left : null;
}

/**
 * The line between the invitation and the itinerary: a note in the couple's
 * voice, and — while the day is still ahead — how long there is to wait.
 */
export function IntroBand({ lang = 'en', weddingDate }: { lang?: Lang; weddingDate?: string | null }) {
  const days = daysUntil(weddingDate);

  return (
    <section className="intro-band">
      <p className="intro-script">
        &ldquo;The best journeys<i>lead to forever&rdquo; <Heart size={13} fill="currentColor" /></i>
      </p>

      <div>
        <h2>{t(lang, 'intro.subtitle')}</h2>
        <p className="intro-thanks">Thank you for being part of our story!</p>
        <div className="intro-heart" aria-hidden="true">
          <span /><Heart size={13} fill="currentColor" /><span />
        </div>
      </div>

      {days === null ? (
        <span />
      ) : (
        <div className="countdown">
          <small>Countdown</small>
          <strong>{days}</strong>
          <small>{days === 1 ? 'day to go' : 'days to go'}</small>
        </div>
      )}
    </section>
  );
}
