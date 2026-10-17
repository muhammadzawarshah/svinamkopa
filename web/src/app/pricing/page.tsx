import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  Camera,
  Check,
  Cloud,
  Share2,
  Smartphone,
  Facebook,
  Heart,
  Instagram,
  Lock,
  Star,
  Users,
  Youtube,
} from 'lucide-react';
import { LandingHeader } from '@/components/marketing/LandingHeader';
import { LandingMotion } from '@/components/marketing/LandingMotion';
import { LandingNavigation } from '@/components/marketing/LandingNavigation';
import { PricingSection } from '@/components/marketing/PricingSection';
import {
  FooterSessionLink,
  HeroSessionCta,
  LandingHeaderActions,
  LandingHeroCta,
} from '@/components/marketing/SessionNav';
import '@/styles/landing.css';
import '@/styles/landing-hero.css';
import '@/styles/landing-reference-theme.css';
import '@/styles/landing-editorial.css';
import '@/styles/landing-cinematic.css';
import '@/styles/landing-navigation.css';
import '@/styles/landing-motion.css';
import '@/styles/landing-colors.css';
import '@/styles/landing-home-reference.css';
import { BrandLogo } from '@/components/brand/BrandLogo';

export const metadata = {
  title: 'Wedding Studio',
  description: 'A wedding website and a shared guest memories feed, in one private space.',
};

const PRODUCT_NAME = 'Wedding Studio';
const TAGLINE = 'Your Moments, Forever';

const API_URL =
  process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

/**
 * Social accounts, when there are any.
 *
 * Empty means the icon still renders — the footer is designed around the row —
 * but as plain marks rather than links, because a link to nowhere is worse
 * than a mark that does nothing. Fill a URL in and it becomes a real link.
 */
const SOCIAL: Array<{ key: string; label: string; url: string; Icon: typeof Instagram }> = [
  { key: 'instagram', label: 'Instagram', url: '', Icon: Instagram },
  { key: 'facebook', label: 'Facebook', url: '', Icon: Facebook },
  { key: 'youtube', label: 'YouTube', url: '', Icon: Youtube },
];

const NAV = [
  { href: '#home', label: 'Home', active: true },
  { href: '#features', label: 'Features' },
  { href: '#packages', label: 'Packages' },
  { href: '#gallery', label: 'Gallery' },
  { href: '#how', label: 'How It Works' },
  { href: '#faq', label: 'FAQ' },
];

const FEATURES = [
  { Icon: Camera, title: 'Collect', sub: 'Photos & Videos' },
  { Icon: Lock, title: 'Private', sub: 'Only invited guests' },
  { Icon: Smartphone, title: 'Mobile App', sub: 'iOS & Android' },
  { Icon: Users, title: 'Easy for Guests', sub: 'No App Needed' },
  { Icon: Cloud, title: 'Cloud Storage', sub: 'All moments in one place' },
  { Icon: Share2, title: 'Share & Download', sub: 'Beautiful albums' },
  { Icon: Heart, title: 'Real Emotions', sub: 'Messages from loved ones' },
];
const GALLERY_PHOTOS = [
  { key: 'detail', alt: 'Bride beneath an arch of blush roses' },
  { key: 'ribbon-1', alt: 'Newlyweds walking through a shower of petals' },
  { key: 'ribbon-2', alt: 'Blush and ivory wedding bouquet' },
  { key: 'ribbon-3', alt: 'Wedding guests sharing a laugh' },
  { key: 'ribbon-4', alt: 'Gold wedding bands with rose petals' },
  { key: 'ribbon-5', alt: 'A first dance under warm fairy lights' },
  { key: 'venue', alt: 'Candlelit wedding reception tables' },
];

const STEPS = [
  { n: '01', title: 'Create Your Event', body: ['Set up your wedding event', 'in minutes and get your', 'unique code.'] },
  { n: '02', title: 'Share with Guests', body: ['Share the code or QR with', 'your guests. No app', 'needed.'] },
  { n: '03', title: 'Guests Upload', body: ['Guests share their photos,', 'videos and messages in', 'real-time.'] },
  { n: '04', title: 'Relive Forever', body: ['All your memories in one', 'beautiful, private gallery', 'to keep forever.'] },
];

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
    a: 'Fourteen days with everything switched on, and no card asked for. Build the whole site before you decide.',
  },
];

/**
 * Where each photo comes from.
 *
 * The platform owner can replace any of them from their console; whatever
 * they have not replaced falls back to the file this app ships with, so the
 * page is never missing an image. A failed lookup falls back the same way —
 * the marketing page must render even when the API is having a bad minute.
 */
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
    <div className="lp lp-reference" id="top">
      <LandingMotion />
      {/* ------------------------------------- header, hero, strip, steps -- */}
      <LandingHeader>
        <div className="lph-canvas lph-header-canvas">
          <Link href="/pricing" className="lph-brand" aria-label={`${PRODUCT_NAME} home`}>
            <span className="wh-brand-mark" aria-hidden="true">W</span>
            <b>{PRODUCT_NAME}</b>
            <span>{TAGLINE}</span>
          </Link>

          <LandingNavigation />

          <div className="lph-header-actions"><Heart className="wh-header-heart" aria-hidden="true" /><LandingHeaderActions /></div>
        </div>
      </LandingHeader>

      <section className="wh-hero" id="home" aria-labelledby="home-title">
        <div className="wh-hero-canvas">
          <div className="wh-art">
            <Image src="/marketing/landing/hero-art.jpg" alt="Wedding Studio on two phones, with a shared wedding gallery, guest memories and a Scan & Share invitation" fill priority sizes="(max-width: 899px) 100vw, 60vw" />
          </div>
          <Image className="wh-heart" src="/marketing/landing/heart-left.png" alt="" width={64} height={74} />
          <div className="wh-copy">
            <p className="wh-eyebrow"><i aria-hidden="true" />For couples, families and friends<i aria-hidden="true" /></p>
            <h1 id="home-title">Turn Your<br />Special Day into<br /><em>Lasting Memories</em></h1>
            <p className="wh-description">A simple and beautiful way to collect all your wedding moments<br className="wh-desktop-break" /> from your guests &mdash; photos, videos and messages, all in one private<br className="wh-desktop-break" /> place. No app, no hassle, just a code.</p>
            <ul className="wh-checks">
              {['Collect photos & videos from guests', 'Works on web and mobile app', 'Private & secure', 'Real moments, forever'].map(text => (
                <li key={text}><span><Check aria-hidden="true" /></span>{text}</li>
              ))}
            </ul>
            <div className="wh-actions">
              <LandingHeroCta className="wh-primary" />
              <a className="wh-secondary" href="#packages">See packages</a>
            </div>
            <div className="wh-trust">
              <div className="wh-avatars" aria-hidden="true">
                {[1, 2, 3, 4, 5].map(guest => <Image key={guest} src={`/marketing/avatars/guest-${guest}.webp`} alt="" width={40} height={40} />)}
              </div>
              <div><span>Trusted by 10,000+ couples</span><div className="wh-stars" role="img" aria-label="5 out of 5 stars">{[1, 2, 3, 4, 5].map(n => <Star key={n} aria-hidden="true" />)}</div></div>
            </div>
          </div>
        </div>
      </section>

      <section className="wh-feature-band" id="features" aria-label="Features">
        <ul className="wh-features">
          {FEATURES.map(({ Icon, title, sub }) => (
            <li key={title}><span className="wh-feature-icon"><Icon aria-hidden="true" /></span><span><b>{title}</b><small>{sub}</small></span></li>
          ))}
        </ul>
      </section>

      <section className="wh-how" id="how" aria-labelledby="how-title">
        <h2 id="how-title">How It Works</h2>
        <p>Get started in just a few simple steps.</p>
        <ol className="wh-steps">
          {STEPS.map(({ n, title, body }, index) => (
            <li key={n}>
              <span className="wh-step-number">{n}</span>
              <Image src={`/marketing/landing/step-${index + 1}.png`} alt="" width={88} height={88} />
              <div><h3>{title}</h3><p>{body.join(' ')}</p></div>
              {index < STEPS.length - 1 && <span className="wh-step-arrow" aria-hidden="true"><ArrowRight /></span>}
            </li>
          ))}
        </ol>
      </section>

      {/* ------------------------------------------------------- gallery -- */}
      <section className="lp-section" id="gallery">
        <div className="lp-wrap">
          <div className="lp-editorial-head">
            <div>
              <p className="lp-eyebrow"><span>02</span> A different point of view</p>
              <h2 className="lp-h2">One beautiful day.<br /><em>A thousand little stories.</em></h2>
            </div>
            <div className="lp-editorial-aside">
              <p className="lp-lede">The happy tears. The dance-floor chaos. The things you missed while making memories of your own.</p>
              <Link className="lp-textlink" href="/signup">Create your own gallery <ArrowRight /></Link>
            </div>
          </div>
          <div className="lp-editorial-gallery">
            {[
              { key: 'ribbon-1', label: 'The just-married feeling', alt: 'Newlyweds celebrating beneath a shower of petals' },
              { key: 'detail', label: 'The main character moment', alt: 'A bride beneath a garden arch of roses' },
              { key: 'ribbon-2', label: 'The little details', alt: 'An ivory and blush wedding bouquet' },
              { key: 'ribbon-3', label: 'Your favourite people', alt: 'Wedding guests laughing in a garden' },
              { key: 'ribbon-5', label: 'One more dance', alt: 'A first dance beneath warm fairy lights' },
            ].map(({ key, label, alt }, index) => (
              <figure className={`lp-editorial-photo lp-editorial-photo-${index + 1}`} key={key}>
                <Image src={photo(key, `/marketing/gallery-samples/${key}.webp`)} alt={alt} fill sizes="(max-width: 600px) 90vw, 33vw" />
                <figcaption>{label}</figcaption>
              </figure>
            ))}
          </div>
          <details className="lp-gallery-more">
            <summary><span className="lp-gallery-more-label">Discover more moments</span><span className="lp-gallery-less-label">Show fewer moments</span></summary>
            <div className="lp-gallery-extras">
              {GALLERY_PHOTOS.filter(({ key }) => ['ribbon-4', 'venue'].includes(key)).map(({ key, alt }) => (
                <div className="lp-tile" key={key}>
                  <Image src={photo(key, `/marketing/gallery-samples/${key}.webp`)} alt={alt} fill sizes="(max-width: 560px) 90vw, 50vw" />
                </div>
              ))}
            </div>
          </details>
        </div>
      </section>

      <section className="lp-experience">
        <div className="lp-wrap">
          <div className="lp-editorial-head">
            <div>
              <p className="lp-eyebrow"><span>03</span> Thoughtfully made for you</p>
              <h2 className="lp-h2">All the love.<br /><em>None of the fuss.</em></h2>
            </div>
            <p className="lp-lede">A place for your people to share, and for you to come back to. Long after the last dance.</p>
          </div>
          <div className="lp-experience-grid">
            <article className="lp-experience-photo">
              <Image src={photo('ribbon-5', '/marketing/gallery-samples/ribbon-5.webp')} alt="A couple sharing their first dance" fill sizes="(max-width: 760px) 90vw, 55vw" />
              <div className="lp-experience-photo-copy">
                <Camera aria-hidden="true" />
                <h3>See the day<br />through their eyes.</h3>
                <p>Photos, films and heartfelt wishes.<br />One gallery that tells your whole story.</p>
              </div>
            </article>
            <article className="lp-private-card">
              <div className="lp-private-visual" aria-hidden="true">
                <span className="lp-private-lock"><Lock /></span>
                <div className="lp-private-people">
                  {[1, 2, 3].map((guest) => <Image key={guest} src={`/marketing/avatars/guest-${guest}.webp`} alt="" width={44} height={44} />)}
                </div>
                <span className="lp-private-caption">By invitation. With love.</span>
              </div>
              <div>
                <p className="lp-section-note">JUST YOUR INNER CIRCLE</p>
                <h3>Your people.<br />Your private space.</h3>
                <p>One invitation link. Your own access code. A gallery shared with the people who belong there.</p>
              </div>
            </article>
          </div>
          <div className="lp-experience-foot"><span><Users /> No app needed for guests</span><span><Lock /> Private by invitation</span><span><Heart /> Download your favourites</span></div>
        </div>
      </section>

      {/* ------------------------------------------------------ packages -- */}
      <section className="lp-packages" id="packages">
        <div className="lp-wrap">
          <div className="lp-packages-head">
            <p className="lp-eyebrow"><span>04</span> A place for your forever</p>
            <h2 className="lp-h2">A little space for<br /><em>your big day.</em></h2>
            <p className="lp-lede">Choose the home that fits your celebration.</p>
          </div>
          <PricingSection />
        </div>
      </section>

      {/* ----------------------------------------------------------- faq -- */}
      <section className="lp-section" id="faq">
        <div className="lp-wrap lp-faq-layout">
          <div className="lp-faq-intro">
            <p className="lp-eyebrow"><span>05</span> A little reassurance</p>
            <h2 className="lp-h2">Good questions.<br /><em>Simple answers.</em></h2>
            <p className="lp-lede">A few things you might be wondering before your big day.</p>
            <span className="lp-faq-flower" aria-hidden="true"><Heart /></span>
          </div>
          <div className="lp-faq-grid">
            {FAQS.map((item, index) => (
              <details className="lp-faq" key={item.q}>
                <summary><span className="lp-faq-number" aria-hidden="true">0{index + 1}</span><span>{item.q}</span></summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------------- cta -- */}
      <section className="lp-cta">
        <div className="lp-cta-photo"><Image src={photo('venue', '/marketing/gallery-samples/venue.webp')} alt="" fill sizes="100vw" /></div>
        <div className="lp-cta-scrim" />
        <div className="lp-wrap lp-cta-grid">
          <div className="lp-cta-copy">
            <p className="lp-eyebrow">The beginning of your forever</p>
            <h2 className="lp-h2">Your day deserves<br /><em>to be remembered.</em></h2>
            <p>Create a home for your wedding and all the moments that come with it.</p>
            <div className="lp-cta-actions">
              <HeroSessionCta />
              <a className="lp-btn lp-btn-ghost" href="#packages">View packages</a>
            </div>
          </div>

        </div>
      </section>

      {/* -------------------------------------------------------- footer -- */}
      <footer className="lp-footer">
        <div className="lp-wrap lp-footer-signature" aria-hidden="true">Wedding Studio<span>Your moments. Forever.</span></div>
        <div className="lp-wrap lp-footer-row">
          <span className="lp-brand">
            <span className="lp-seal" aria-hidden="true"><BrandLogo /></span>
            <span className="lp-brand-name">
              <b>{PRODUCT_NAME}</b>
              <span>{TAGLINE}</span>
            </span>
          </span>

          <div className="lp-footer-mid">
            <nav className="lp-navlinks" aria-label="Footer">
              {NAV.map((item) => (
                <a
                  key={item.label}
                  className={`lp-navlink${item.active ? ' is-active' : ''}`}
                  href={item.href}
                >
                  {item.label}
                </a>
              ))}
            </nav>
            <nav className="lp-footer-legal" aria-label="Legal">
              <Link href="/terms-and-conditions">Terms</Link>
              <Link href="/community-guidelines">Guidelines</Link>
              <FooterSessionLink />
            </nav>
          </div>

          <div className="lp-social">
            {SOCIAL.filter(({ url }) => url).map(({ key, label, url, Icon }) =>
              url ? (
                <a key={key} href={url} aria-label={label} target="_blank" rel="noreferrer">
                  <Icon />
                </a>
              ) : (
                <span key={key} aria-hidden="true"><Icon /></span>
              ),
            )}
          </div>

          <p className="lp-made">
            Made with <b>♥</b><br />for beautiful stories
          </p>
        </div>
      </footer>
    </div>
  );
}
