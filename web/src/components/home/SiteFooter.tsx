import { CalendarDays, Plane, Users } from 'lucide-react';
import Link from 'next/link';
import type { WeddingOverview } from '@/lib/types';
import { t, type Lang } from '@/lib/i18n';

/** Page footer showing the wedding date from the overview. */
export function SiteFooter({ overview, lang = 'en' }: { overview: WeddingOverview; lang?: Lang }) {
  return (
    <footer>
      <div className="brand footer-brand">
        <Plane size={20} /><span>A & A</span>
      </div>
      <p>{t(lang, 'footer.tagline')}</p>
      <nav className="footer-links" aria-label="Legal links">
        <Link href="/terms-and-conditions">{t(lang, 'footer.terms')}</Link>
        <Link href="/community-guidelines">{t(lang, 'footer.guidelines')}</Link>
      </nav>
      <div className="footer-events">
        <div className="footer-event">
          <CalendarDays size={16} />
          <span><strong>{t(lang, 'footer.latviaWedding')}</strong>{overview.weddingDate}</span>
        </div>
        <div className="footer-event">
          <Users size={16} />
          <span><strong>{t(lang, 'footer.indianCeremony')}</strong>18.07.2026</span>
        </div>
      </div>
    </footer>
  );
}
