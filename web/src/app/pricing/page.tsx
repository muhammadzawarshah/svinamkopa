import Image from 'next/image';
import Link from 'next/link';
import { Parisienne } from 'next/font/google';
import { ArrowRight, Camera, Heart, Lock, Play, Smartphone } from 'lucide-react';
import { LandingHeader } from '@/components/marketing/LandingHeader';
import { LandingNavigation } from '@/components/marketing/LandingNavigation';
import { PricingSection } from '@/components/marketing/PricingSection';
import { WeddingMemoriesCollage } from '@/components/marketing/WeddingMemoriesCollage';
import { FooterSessionLink, HeroSessionCta, LandingHeaderActions, LandingHeroCta } from '@/components/marketing/SessionNav';
import '@/styles/landing.css';
import '@/styles/landing-sage.css';

export const metadata = {
  title: 'Wedding Studio',
  description: 'A wedding website and a shared guest memories feed, in one private space.',
};
/** Handwritten face for the "Real Moments" note beside the hero phones. */
const script = Parisienne({ subsets: ['latin'], weight: '400' });
const API_URL = process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
const FEATURES = [
  { Icon: Camera, title: 'Every little moment', sub: 'Photos, videos & heartfelt wishes' },
  { Icon: Heart, title: 'Made for your story', sub: 'Your own beautiful wedding space' },
  { Icon: Smartphone, title: 'Simple for everyone', sub: 'No app needed for guests' },
  { Icon: Lock, title: 'Private & secure', sub: 'Only shared with your people' },
];
const STEPS = [
  { title: 'Create your event', body: 'Set up your wedding in minutes and get your unique invitation code.' },
  { title: 'Invite your people', body: 'Share your link or QR code with the people who make your day special.' },
  { title: 'Collect the moments', body: 'Guests add photos, videos and messages from any phone.' },
  { title: 'Relive it all', body: 'Return to your private gallery and download your favourite memories.' },
];
function Botanical({ className = '' }: { className?: string }) {
  return <svg className={`sage-botanical ${className}`} viewBox="0 0 180 300" fill="none" aria-hidden="true">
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
  </svg>;
}
const FAQS = [
  {
    q: 'Do guests need to install anything?',
    a: 'No. They open the link, type the four-digit code from your invitation, and they are in — on any phone, in any browser.',
  },
  {
    q: 'Who can see our photos?',
    a: 'Only people with your code. Nothing is public, nothing is indexed by search engines, and the code never opens your dashboard.',
  },
  {
    q: 'Can we download everything afterwards?',
    a: 'Yes — every photo and video at full quality, whenever you like. The memories outlast the wedding and they stay yours.',
  },
  {
    q: 'What if we change our minds about a package?',
    a: 'Change or cancel at any time from your dashboard. You are charged the new rate from the moment it starts.',
  },
  {
    q: 'We organise weddings for a living — can we run several?',
    a: 'Yes. An organiser account keeps every client’s wedding in one console, each with its own site, code and package.',
  },
  {
    q: 'Is there a free trial?',
    a: 'Two days with everything switched on, and no card asked for. Build the whole site before you decide.',
  },
];

async function photoSources(): Promise<(key: string, fallback?: string) => string> {
  let overrides: Record<string, string> = {};
  try {
    const response = await fetch(`${API_URL}/platform/marketing/images`, { cache: 'no-store' });
    if (response.ok) overrides = (await response.json()) as Record<string, string>;
  } catch {
    // Keep the shipped images.
  }
  return (key: string, fallback?: string) => {
    // `/uploads/...` is proxied to the API host by the rewrite in
    // next.config.mjs, so the path stays same-origin and needs no
    // `remotePatterns` entry.
    return overrides[key] ?? fallback ?? `/marketing/${key}.jpg`;
  };
}


export default async function PricingPage() {
  const photo = await photoSources();
  return (
    <div className="lp sage-home" id="top">
      <LandingHeader>
        <div className="sage-header-inner">
          <Link href="/" className="sage-brand" aria-label="Svinamkopa home">
              <Image className="sage-brand-logo" src="/brand/svinamkopa-logo.jpeg" alt="svinamkop&#257; lv" width={72} height={72} sizes="(max-width: 620px) 60px, 72px" priority />
            </Link>
          <LandingNavigation />
          <div className="lph-header-actions"><LandingHeaderActions /></div>
        </div>
      </LandingHeader>
      <main>
        <section className="sage-hero" id="home" aria-labelledby="home-title">
          <div className="sage-container sage-hero-inner">
            <div className="sage-hero-copy">
              <p className="sage-eyebrow">FOR WEDDINGS. FOR FOREVER.</p>
              <h1 id="home-title">Your day.<br />Our <em>beautiful</em> story.</h1>
              <p className="sage-description">From the first hello to forever, collect the real moments, the little details and the big emotions &mdash; so you can relive them for a lifetime.</p>
              <div className="sage-actions">
                <LandingHeroCta className="sage-button" />
                <a className="sage-hero-video-link" href="#how">
                  <span className="sage-play-circle"><Play size={13} fill="currentColor" /></span>
                  <span>Watch how it works</span>
                </a>
              </div>
            </div>
          </div>
          {/* The phones photo runs to the page edge and melts into the cream on its left and bottom. */}
          <div className="sage-hero-scene">
            <Image
              src="/marketing/landing/hero-phones.webp"
              alt="The Wedding Memories app open on two phones, among roses and gold rings"
              fill
              sizes="(max-width: 960px) 100vw, 64vw"
              priority
            />
            <div className={`sage-handwritten-note ${script.className}`} aria-hidden="true">
              <span>Real<br />Moments<br />Always<br />With You</span>
              <Heart size={18} />
            </div>
          </div>
        </section>
        <section className="sage-feature-band" id="features" aria-label="Features">
          <ul className="sage-container sage-features">{FEATURES.map(({ Icon, title, sub }) => <li key={title}><Icon aria-hidden="true" /><div><b>{title}</b><span>{sub}</span></div></li>)}</ul>
        </section>
        <section className="sage-story" id="story" aria-labelledby="story-title">
          <div className="sage-container sage-story-grid">
            <div className="sage-story-art"><div className="sage-arch"><Image src={photo('ribbon-4', '/marketing/western-sage/ribbon-4.webp')} alt="Gold wedding bands nestled beside blush roses on ivory linen" fill sizes="(max-width: 700px) 75vw, 32vw" /></div><Botanical /><span className="sage-photo-caption">A little piece of forever</span></div>
            <div className="sage-story-copy"><p className="sage-eyebrow">Our story</p><h2 id="story-title">Two hearts,<br />one journey.</h2><p className="sage-description">Every love story is unique. Wedding Studio brings yours together in one beautiful, private space &mdash; from your wedding website to all the memories your guests capture along the way.</p><a className="sage-button sage-button-outline" href="#how">See how it works <ArrowRight /></a></div>
          </div>
        </section>
        <section className="sage-gallery" id="gallery" aria-labelledby="gallery-title">
          <div className="sage-container sage-gallery-grid">
            <div className="sage-gallery-copy"><p className="sage-eyebrow">Our gallery</p><h2 id="gallery-title">Moments that<br />last forever.</h2><p className="sage-description">The happy tears, the little details, the last dance. A place for every perspective of your beautiful day.</p><a className="sage-button" href="#more-moments">Explore the moments <ArrowRight /></a></div>
            <div className="sage-gallery-photos">
              <figure className="sage-gallery-tall"><Image src={photo('detail', '/marketing/western-sage/detail.webp')} alt="A bride in an ivory lace wedding dress beneath a sunlit stone garden arch" fill sizes="(max-width: 700px) 50vw, 26vw" /></figure>
              <figure><Image src={photo('ribbon-2', '/marketing/western-sage/ribbon-2.webp')} alt="Delicate ivory and blush wedding flowers" fill sizes="(max-width: 700px) 50vw, 26vw" /></figure>
              <figure><Image src={photo('venue', '/marketing/western-sage/venue.webp')} alt="Flowers and candlelight at a wedding reception" fill sizes="(max-width: 700px) 50vw, 26vw" /></figure>
              <Botanical />
            </div>
          </div>
          <details className="sage-container sage-more" id="more-moments"><summary>More beautiful moments <span aria-hidden="true">+</span></summary><div className="sage-extra-photos">{[
            { key: 'ribbon-1', alt: 'Newlyweds celebrating with their guests' },
            { key: 'ribbon-3', alt: 'Wedding guests sharing a laugh' },
            { key: 'ribbon-5', alt: 'A first dance beneath warm fairy lights' },
          ].map(({ key, alt }) => <figure key={key}><Image src={photo(key, `/marketing/western-sage/${key}.webp`)} alt={alt} fill sizes="(max-width: 700px) 90vw, 30vw" /></figure>)}</div></details>
        </section>
        <WeddingMemoriesCollage memories={[
          { src: photo('hero', '/marketing/landing/hero-sage-hd.webp'), alt: 'Bride and groom sharing a quiet moment with an ivory rose bouquet', caption: 'Just the two of you' },
          { src: photo('ribbon-1', '/marketing/western-sage/ribbon-1.webp'), alt: 'Newlyweds celebrating with their guests', caption: 'The just-married feeling' },
          { src: photo('detail', '/marketing/western-sage/detail.webp'), alt: 'A bride in an ivory lace gown and veil beneath a stone garden arch', caption: 'A moment to remember' },
          { src: photo('ribbon-2', '/marketing/western-sage/ribbon-2.webp'), alt: 'Ivory and blush wedding flowers', caption: 'The little details' },
          { src: photo('ribbon-3', '/marketing/western-sage/ribbon-3.webp'), alt: 'Wedding guests sharing a laugh', caption: 'Your favourite people' },
          { src: photo('ribbon-5', '/marketing/western-sage/ribbon-5.webp'), alt: 'A couple sharing their first dance under fairy lights', caption: 'One more dance' },
          { src: photo('venue', '/marketing/western-sage/venue.webp'), alt: 'Newlyweds beside candlelit wedding reception tables overlooking a lake', caption: 'An evening full of love' },
          { src: photo('ribbon-4', '/marketing/western-sage/ribbon-4.webp'), alt: 'Gold wedding rings beside blush roses', caption: 'A little piece of forever' },
        ]} />
        <section className="sage-packages" id="packages" aria-labelledby="packages-title">
          <Botanical /><div className="sage-container"><div className="sage-section-heading"><p className="sage-eyebrow">Our packages</p><h2 id="packages-title">Packages for every love story.</h2><p className="sage-description">Choose the perfect home for your wedding and your memories.</p></div><PricingSection /></div>
        </section>
        <section className="sage-how" id="how" aria-labelledby="how-title"><div className="sage-container"><div className="sage-section-heading"><p className="sage-eyebrow">Beautifully simple</p><h2 id="how-title">From your day, to forever.</h2><p className="sage-description">A few little steps. A lifetime of memories.</p></div><ol className="sage-steps">{STEPS.map(({ title, body }, index) => <li key={title}><span>0{index + 1}</span><h3>{title}</h3><p>{body}</p></li>)}</ol></div></section>
        <section className="sage-faq" id="faq" aria-labelledby="faq-title"><div className="sage-container sage-faq-grid"><div><p className="sage-eyebrow">A little reassurance</p><h2 id="faq-title">Good questions.<br />Simple answers.</h2><p className="sage-description">A few things you might be wondering before your big day.</p></div><div>{FAQS.map(item => <details key={item.q}><summary>{item.q}<span aria-hidden="true">+</span></summary><p>{item.a}</p></details>)}</div></div></section>
        <section className="sage-closing" aria-labelledby="closing-title">
          <div className="sage-closing-photo">
            <Image src={photo('venue', '/marketing/western-sage/venue.webp')} alt="" fill sizes="100vw" />
          </div>
          <div className="sage-container sage-closing-content">
            <h2 id="closing-title">Your day deserves<br />to be remembered.</h2>
            <p className="sage-description">Create a private gallery and bring every perspective together<br className="sage-closing-break" /> in one beautiful place.</p>
            <div className="sage-closing-actions">
              <HeroSessionCta />
              <a className="sage-button sage-button-outline" href="#gallery">Explore the gallery <ArrowRight /></a>
            </div>
          </div>
        </section>
      </main>
      <footer className="sage-footer">
        <div className="sage-container">
          <div className="sage-footer-main">
            <Link href="/" className="sage-brand" aria-label="Svinamkopa home">
              <Image className="sage-brand-logo" src="/brand/svinamkopa-logo.jpeg" alt="svinamkop&#257; lv" width={96} height={96} sizes="96px" />
            </Link>
            <nav className="sage-footer-nav" aria-label="Footer">
              <a href="#home">Home</a>
              <a href="#story">Our story</a>
              <a href="#gallery">Gallery</a>
              <a href="#packages">Packages</a>
              <a href="#how">How it works</a>
              <a href="#faq">FAQ</a>
            </nav>
            <p className="sage-footer-note">Made with <Heart aria-label="love" /><span>for beautiful stories</span></p>
          </div>
          <div className="sage-footer-bottom">
            <p>&copy; {new Date().getFullYear()} Wedding Studio. All rights reserved.</p>
            <nav className="sage-legal" aria-label="Legal and account">
              <Link href="/terms-and-conditions">Terms &amp; conditions</Link>
              <Link href="/community-guidelines">Community guidelines</Link>
              <FooterSessionLink />
            </nav>
          </div>
        </div>
      </footer>
    </div>
  );
}
