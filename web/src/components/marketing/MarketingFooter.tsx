import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, ArrowUp, Heart, LockKeyhole, Sparkles } from 'lucide-react';
import { FooterSessionLink } from './SessionNav';
import type { LandingCopy } from '@/lib/landing-i18n';
import '@/styles/site-footer.css';

export function MarketingFooter({ copy }: { copy: LandingCopy['footer'] }) {
  return (
    <footer className="story-footer" id="footer" aria-labelledby="platform-footer-title">
      <div className="story-footer-orbit" aria-hidden="true" />
      <div className="story-footer-inner">
        <div className="story-footer-topline"><span>{copy.topline}</span><Heart size={15} aria-hidden="true" /></div>
        <div className="story-footer-grid">
          <div className="story-footer-intro">
            <Link href="/" className="story-footer-brand" aria-label="Svinamkopa home">
              <span className="story-footer-logo"><Image src="/brand/svinamkopa-logo.jpeg" alt="Svinamkopa" width={60} height={60} sizes="60px" /></span>
              <span>Svinamkopa<small>{copy.tagline}</small></span>
            </Link>
            <h2 className="story-footer-title" id="platform-footer-title">{copy.title1}<br /><em>{copy.title2}</em></h2>
            <p className="story-footer-description">{copy.description}</p>
          </div>
          <nav className="story-footer-nav" aria-label="Explore Svinamkopa">
            <h3>{copy.explore}</h3>
            <a href="#story">{copy.ourStory} <ArrowUpRight aria-hidden="true" /></a>
            <a href="#gallery">{copy.theGallery} <ArrowUpRight aria-hidden="true" /></a>
            <a href="#packages">{copy.ourPackages} <ArrowUpRight aria-hidden="true" /></a>
            <a href="#how">{copy.howItWorks} <ArrowUpRight aria-hidden="true" /></a>
          </nav>
          <nav className="story-footer-nav" aria-label="Your Svinamkopa account">
            <h3>{copy.yourSpace}</h3>
            <Link href="/signup">{copy.createWedding} <ArrowUpRight aria-hidden="true" /></Link>
            <FooterSessionLink />
            <a href="#faq">{copy.qa} <ArrowUpRight aria-hidden="true" /></a>
          </nav>
          <div className="story-footer-keepsake">
            <Sparkles size={23} strokeWidth={1.3} aria-hidden="true" />
            <p>{copy.keepsake1}<br /><em>{copy.keepsake2}</em></p>
            <span><LockKeyhole size={13} aria-hidden="true" />{copy.private}</span>
          </div>
        </div>
        <div className="story-footer-signoff"><span>{copy.signoff}</span><a href="#home">{copy.backToTop} <ArrowUp size={15} aria-hidden="true" /></a></div>
        <div className="story-footer-bottom">
          <p>&copy; {new Date().getFullYear()} Svinamkopa. {copy.rights}</p>
          <nav aria-label="Legal information"><a href="https://wa.me/37126418961?text=Hi%20Svinamkopa%20Support%2C%20I%20need%20help." target="_blank" rel="noopener noreferrer">WhatsApp (+371 26418961)</a><Link href="/help">Support</Link><Link href="/privacy-policy">Privacy Policy</Link><Link href="/terms-and-conditions">{copy.terms}</Link><Link href="/community-guidelines">{copy.guidelines}</Link></nav>
        </div>
      </div>
    </footer>
  );
}
