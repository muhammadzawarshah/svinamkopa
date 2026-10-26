import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, ArrowUp, Heart, LockKeyhole, Sparkles } from 'lucide-react';
import { FooterSessionLink } from './SessionNav';
import '@/styles/site-footer.css';

export function MarketingFooter() {
  return (
    <footer className="story-footer" id="footer" aria-labelledby="platform-footer-title">
      <div className="story-footer-orbit" aria-hidden="true" />
      <div className="story-footer-inner">
        <div className="story-footer-topline"><span>A little planning. A lifetime of memories.</span><Heart size={15} aria-hidden="true" /></div>
        <div className="story-footer-grid">
          <div className="story-footer-intro">
            <Link href="/" className="story-footer-brand" aria-label="Wedding Studio home">
              <span className="story-footer-logo"><Image src="/brand/svinamkopa-logo.jpeg" alt="Svinamkopa" width={60} height={60} sizes="60px" /></span>
              <span>Wedding Studio<small>Your story, beautifully together.</small></span>
            </Link>
            <h2 className="story-footer-title" id="platform-footer-title">Your moments.<br /><em>Forever together.</em></h2>
            <p className="story-footer-description">A beautiful home for your wedding day and every little memory that makes it yours.</p>
          </div>
          <nav className="story-footer-nav" aria-label="Explore Wedding Studio">
            <h3>Explore</h3>
            <a href="#story">Our story <ArrowUpRight aria-hidden="true" /></a>
            <a href="#gallery">The gallery <ArrowUpRight aria-hidden="true" /></a>
            <a href="#packages">Our packages <ArrowUpRight aria-hidden="true" /></a>
            <a href="#how">How it works <ArrowUpRight aria-hidden="true" /></a>
          </nav>
          <nav className="story-footer-nav" aria-label="Your Wedding Studio account">
            <h3>Your space</h3>
            <Link href="/signup">Create your wedding <ArrowUpRight aria-hidden="true" /></Link>
            <FooterSessionLink />
            <a href="#faq">Questions &amp; answers <ArrowUpRight aria-hidden="true" /></a>
          </nav>
          <div className="story-footer-keepsake">
            <Sparkles size={23} strokeWidth={1.3} aria-hidden="true" />
            <p>One beautiful day.<br /><em>So many ways to remember.</em></p>
            <span><LockKeyhole size={13} aria-hidden="true" />Your celebration. Your private space.</span>
          </div>
        </div>
        <div className="story-footer-signoff"><span>Made with love, for your kind of forever.</span><a href="#home">Back to top <ArrowUp size={15} aria-hidden="true" /></a></div>
        <div className="story-footer-bottom">
          <p>&copy; {new Date().getFullYear()} Wedding Studio. All rights reserved.</p>
          <nav aria-label="Legal information"><Link href="/terms-and-conditions">Terms &amp; conditions</Link><Link href="/community-guidelines">Community guidelines</Link></nav>
        </div>
      </div>
    </footer>
  );
}
