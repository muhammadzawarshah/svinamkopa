import { WeddingLogo } from '@/components/brand/WeddingLogo';
import { ArrowUp, ArrowUpRight, CalendarDays, Heart, MapPin } from 'lucide-react';
import Link from 'next/link';
import type { WeddingOverview } from '@/lib/types';
import { t, type Lang } from '@/lib/i18n';
import '@/styles/site-footer.css';

export function SiteFooter({ overview, lang = 'en' }: { overview: WeddingOverview; lang?: Lang }) {
  const couple = [overview.brideName?.trim(), overview.groomName?.trim()].filter(Boolean).join(' & ');
  const links = [
    ['nav.itinerary', '#itinerary'], ['nav.gallery', '#gallery'],
    ['nav.family', '#family'], ['nav.location', '#location'],
  ];
  return (
    <footer className="story-footer story-footer-wedding" aria-labelledby="wedding-footer-title">
      <div className="story-footer-orbit" aria-hidden="true" />
      <div className="story-footer-inner">
        <div className="story-footer-topline"><span>{t(lang, 'footer.together')}</span><Heart size={15} aria-hidden="true" /></div>
        <div className="story-footer-grid">
          <div className="story-footer-intro">
            <div className="story-footer-brand"><span className="story-footer-logo"><WeddingLogo size={60} /></span><span>{t(lang, 'footer.celebration')}<small>{t(lang, 'footer.madeWithLove')}</small></span></div>
            <h2 className="story-footer-title" id="wedding-footer-title">{couple || t(lang, 'footer.celebration')}</h2>
            <p className="story-footer-description">{t(lang, 'footer.thankYou')}</p>
          </div>
          <nav className="story-footer-nav" aria-label={t(lang, 'footer.explore')}>
            <h3>{t(lang, 'footer.explore')}</h3>
            {links.map(([label, href]) => <a key={href} href={href}>{t(lang, label)}<ArrowUpRight aria-hidden="true" /></a>)}
          </nav>
          <nav className="story-footer-nav" aria-label={t(lang, 'nav.memories')}>
            <h3>{t(lang, 'nav.memories')}</h3>
            <Link href="/memories">{t(lang, 'footer.sharedMoments')}<ArrowUpRight aria-hidden="true" /></Link>
            <Link href="/memories/photos">{t(lang, 'footer.photoAlbum')}<ArrowUpRight aria-hidden="true" /></Link>
            <Link href="/memories/reels">{t(lang, 'footer.weddingFilms')}<ArrowUpRight aria-hidden="true" /></Link>
          </nav>
          <div className="story-footer-keepsake">
            <Heart size={23} strokeWidth={1.3} aria-hidden="true" />
            <p>{t(lang, 'footer.saveTheDate')}</p>
            {overview.weddingDate && <span><CalendarDays size={14} aria-hidden="true" />{overview.weddingDate}</span>}
            {overview.venueName && <span><MapPin size={14} aria-hidden="true" />{overview.venueName}</span>}
            {!overview.weddingDate && !overview.venueName && <span>{t(lang, 'footer.detailsSoon')}</span>}
          </div>
        </div>
        <div className="story-footer-signoff"><span>{t(lang, 'footer.sharedMemories')}</span><a href="#top">{t(lang, 'footer.backToTop')}<ArrowUp size={15} aria-hidden="true" /></a></div>
        <div className="story-footer-bottom"><p>{t(lang, 'footer.madeWithLove')}</p><nav aria-label={t(lang, 'footer.legal')}><Link href="/help">Support</Link><Link href="/privacy-policy">Privacy Policy</Link><Link href="/terms-and-conditions">{t(lang, 'footer.terms')}</Link><Link href="/community-guidelines">{t(lang, 'footer.guidelines')}</Link></nav></div>
      </div>
    </footer>
  );
}
