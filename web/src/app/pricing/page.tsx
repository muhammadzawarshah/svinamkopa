import { Fragment } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Cloud,
  Facebook,
  Heart,
  Infinity as InfinityIcon,
  Instagram,
  Lock,
  Quote,
  Share2,
  Smartphone,
  Users,
  Youtube,
} from 'lucide-react';
import { PricingSection } from '@/components/marketing/PricingSection';
import {
  FooterSessionLink,
  HeroSessionCta,
  LandingHeaderActions,
  LandingHeroCta,
} from '@/components/marketing/SessionNav';
import '@/styles/landing.css';
import '@/styles/landing-hero.css';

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
  { href: '#top', label: 'Home', active: true },
  { href: '#packages', label: 'Packages' },
  { href: '#gallery', label: 'Gallery' },
  { href: '#how', label: 'How It Works' },
  { href: '#faq', label: 'FAQ' },
];

const HEADER_NAV = [
  { key: 'home', href: '#top', label: 'Home', active: true },
  { key: 'features', href: '#features', label: 'Features' },
  { key: 'packages', href: '#packages', label: 'Packages' },
  { key: 'gallery', href: '#gallery', label: 'Gallery' },
  { key: 'how', href: '#how', label: 'How It Works' },
  { key: 'faq', href: '#faq', label: 'FAQ' },
];

const HERO_CHECKS = [
  'Collect photos & videos from guests',
  'Works on web and mobile app',
  'Private & secure',
  'Real moments, forever',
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

const STEPS = [
  { n: '01', title: 'Create Your Event', body: ['Set up your wedding event', 'in minutes and get your', 'unique code.'] },
  { n: '02', title: 'Share with Guests', body: ['Share the code or QR with', 'your guests. No app', 'needed.'] },
  { n: '03', title: 'Guests Upload', body: ['Guests share their photos,', 'videos and messages in', 'real-time.'] },
  { n: '04', title: 'Relive Forever', body: ['All your memories in one', 'beautiful, private gallery', 'to keep forever.'] },
];

const QUOTE = {
  text: 'It was so easy to use! All our guests shared amazing photos and videos. We’ll cherish these memories forever!',
  name: 'Sarah & Ali',
  meta: 'Married June 2026',
};

const CTA_POINTS = [
  { Icon: Camera, label: 'Photos & Videos' },
  { Icon: Lock, label: 'Private & Secure' },
  { Icon: InfinityIcon, label: 'Yours Forever' },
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
async function photoSources(): Promise<(key: string) => string> {
  let overrides: Record<string, string> = {};
  try {
    const response = await fetch(`${API_URL}/platform/marketing/images`, { cache: 'no-store' });
    if (response.ok) overrides = (await response.json()) as Record<string, string>;
  } catch {
    // Keep the shipped images.
  }
  return (key: string) => {
    // `/uploads/...` is proxied to the API host by the rewrite in
    // next.config.mjs, so the path stays same-origin and needs no
    // `remotePatterns` entry.
    return overrides[key] ?? `/marketing/${key}.jpg`;
  };
}

export default async function PricingPage() {
  const photo = await photoSources();

  return (
    <div className="lp" id="top">
      {/* ------------------------------------- header, hero, strip, steps -- */}
      {/* Built to the approved reference image: every size is in reference
          pixels times --u (the page width over 1536), so the composition
          scales as one piece. The artwork is cut from that image. */}
      <header className="lph-header">
        <div className="lph-canvas lph-header-canvas">
          <Link href="/pricing" className="lph-brand" aria-label={`${PRODUCT_NAME} home`}>
            <Image className="lph-seal" src="/marketing/landing/seal.png" alt="" width={52} height={51} priority />
            <b>{PRODUCT_NAME}</b>
            <span>{TAGLINE}</span>
          </Link>

          <nav className="lph-nav" aria-label="Sections">
            {HEADER_NAV.map((item) => (
              <a
                key={item.label}
                className={`lph-navlink lph-nav-${item.key}${item.active ? ' is-active' : ''}`}
                href={item.href}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <span className="lph-heart" aria-hidden="true"><Heart /></span>
          <LandingHeaderActions />
        </div>
      </header>

      <section className="lph-hero">
        <div className="lph-canvas lph-hero-canvas">
          <div className="lph-art">
            <Image
              src="/marketing/landing/hero-art.jpg"
              alt="The Wedding Studio app on two phones: the wedding home screen and the shared guest gallery"
              fill
              priority
              sizes="60vw"
            />
          </div>
          <Image className="lph-heart-left" src="/marketing/landing/heart-left.png" alt="" width={64} height={74} />

          <p className="lph-eyebrow"><i aria-hidden="true" />For couples, families and friends<i aria-hidden="true" /></p>
          <h1 className="lph-h1">
            Turn Your<br />Special Day into<br />
            <em>Lasting Memories</em>
          </h1>
          <p className="lph-lede">
            A simple and beautiful way to collect all your wedding moments<br className="lph-br" />{' '}
            from your guests — photos, videos and messages, all in one private<br className="lph-br" />{' '}
            place. No app, no hassle, just a code.
          </p>

          <ul className="lph-checks">
            {HERO_CHECKS.map((label) => (
              <li key={label}><span aria-hidden="true"><Check /></span>{label}</li>
            ))}
          </ul>

          <div className="lph-actions">
            <LandingHeroCta />
            <a className="lph-ghost" href="#packages">See packages</a>
          </div>

          <div className="lph-trust">
            <Image className="lph-avatars" src="/marketing/landing/avatars.png" alt="" width={140} height={44} />
            <span>Trusted by 10,000+ couples</span>
            <Image className="lph-stars" src="/marketing/landing/stars.png" alt="Five stars" width={97} height={21} />
          </div>
        </div>
      </section>

      <section className="lph-strip-band" id="features" aria-label="Features">
        <div className="lph-canvas">
          <ul className="lph-strip">
            {FEATURES.map(({ Icon, title, sub }) => (
              <li key={title}>
                <span className="lph-strip-ic" aria-hidden="true"><Icon /></span>
                <span className="lph-strip-text">
                  <b>{title}</b>
                  <span>{sub}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="lph-how" id="how">
        <div className="lph-canvas">
          <h2 className="lph-how-title">How It Works</h2>
          <p className="lph-how-sub">Get started in just a few simple steps.</p>

          <ol className="lph-steps">
            {STEPS.map(({ n, title, body }, index) => (
              <li className="lph-step" key={n}>
                <span className="lph-step-n" aria-hidden="true">{n}</span>
                <Image className="lph-step-art" src={`/marketing/landing/step-${index + 1}.png`} alt="" width={84} height={95} />
                <span className="lph-step-text">
                  <b>{title}</b>
                  <span>
                    {body.map((line, i) => (
                      <Fragment key={line}>
                        {i > 0 && <br className="lph-br" />}
                        {i > 0 && ' '}
                        {line}
                      </Fragment>
                    ))}
                  </span>
                </span>
                {index < STEPS.length - 1 && (
                  <Image className="lph-step-arrow" src="/marketing/landing/arrow-1.png" alt="" width={40} height={30} />
                )}
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------------- gallery -- */}
      <section className="lp-section" id="gallery">
        <div className="lp-wrap lp-gallery">
          <div className="lp-gallery-copy">
            <h2 className="lp-h2">A Gallery<br />Full of <em>Love</em></h2>
            <p className="lp-lede">
              Every smile, every moment, every guest — all in one beautiful place.
            </p>
            <Link className="lp-textlink" href="/signup">
              See example gallery <ArrowRight />
            </Link>
          </div>

          <div className="lp-mosaic">
            {['ribbon-1', 'ribbon-2', 'detail', 'ribbon-3', 'ribbon-4', 'ribbon-5', 'venue'].map(
              (key, index) => (
                <div className={`lp-tile lp-tile-${index + 1}`} key={key}>
                  <Image
                    src={photo(key)}
                    alt=""
                    fill
                    loading="lazy"
                    sizes="(max-width: 980px) 50vw, 22vw"
                  />
                </div>
              ),
            )}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------ packages -- */}
      <section className="lp-packages" id="packages">
        <div className="lp-wrap">
          <div className="lp-packages-head">
            <p className="lp-eyebrow">Packages</p>
            <h2 className="lp-h2">Pick what you need. <em>Change it whenever.</em></h2>
          </div>
          <PricingSection />
        </div>
      </section>

      {/* --------------------------------------------------- testimonial -- */}
      <section className="lp-band lp-band-2">
        <div className="lp-wrap">
          <div className="lp-quote-row">
            <span className="lp-quote-nav" aria-hidden="true"><ArrowLeft /></span>

            <div className="lp-quote">
              <div className="lp-quote-avatar">
                <Image src={photo('ribbon-2')} alt="" width={86} height={86} loading="lazy" />
              </div>
              <span className="lp-quote-mark" aria-hidden="true"><Quote fill="currentColor" /></span>
              <blockquote>
                <p>{QUOTE.text}</p>
                <cite>
                  — <b>{QUOTE.name}</b> <i aria-hidden="true">|</i> {QUOTE.meta}
                </cite>
              </blockquote>
            </div>

            <span className="lp-quote-nav" aria-hidden="true"><ArrowRight /></span>
          </div>

          <div className="lp-dots" aria-hidden="true">
            <i /><i className="is-on" /><i /><i />
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------------- faq -- */}
      <section className="lp-section" id="faq">
        <div className="lp-wrap">
          <h2 className="lp-h2 lp-rule-title">Questions</h2>
          <p className="lp-band-sub">The things couples ask us before they start.</p>
          <div className="lp-faq-grid">
            {FAQS.map((item) => (
              <div className="lp-faq" key={item.q}>
                <h3>{item.q}</h3>
                <p>{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------------- cta -- */}
      <section className="lp-cta">
        <div className="lp-cta-photo">
          <Image src={photo('closing')} alt="" fill loading="lazy" sizes="100vw" />
        </div>
        <div className="lp-cta-scrim" aria-hidden="true" />

        <div className="lp-wrap lp-cta-grid">
          <div className="lp-cta-copy">
            <h2 className="lp-h2">Ready to Collect Your<br />Wedding Memories?</h2>
            <p>Join thousands of couples who are keeping their special day alive forever.</p>
            <div className="lp-cta-actions">
              <HeroSessionCta />
              <a className="lp-btn lp-btn-ghost" href="#packages">View packages</a>
            </div>
          </div>

          <div className="lp-cta-card">
            {CTA_POINTS.map(({ Icon, label }) => (
              <div key={label}>
                <span className="lp-cta-ic" aria-hidden="true"><Icon /></span>
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------- footer -- */}
      <footer className="lp-footer">
        <div className="lp-wrap lp-footer-row">
          <span className="lp-brand">
            <span className="lp-seal" aria-hidden="true">W</span>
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
            {SOCIAL.map(({ key, label, url, Icon }) =>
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
