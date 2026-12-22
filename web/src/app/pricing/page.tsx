import Image from 'next/image';
import { Fragment } from 'react';
import { MarketingFooter } from '@/components/marketing/MarketingFooter';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { Parisienne } from 'next/font/google';
import { ArrowRight, Camera, Heart, Lock, Play, Smartphone } from 'lucide-react';
import { LandingHeader } from '@/components/marketing/LandingHeader';
import { LandingNavigation } from '@/components/marketing/LandingNavigation';
import { PricingSection } from '@/components/marketing/PricingSection';
import { WeddingMemoriesCollage } from '@/components/marketing/WeddingMemoriesCollage';
import { PhotoImage } from '@/components/marketing/PhotoImage';
import { SiteLoader } from '@/components/marketing/SiteLoader';

import { HeroSessionCta, LandingHeaderActions, LandingHeroCta } from '@/components/marketing/SessionNav';
import { LandingLangProvider, LandingLangToggle, LandingStoreButtons } from '@/components/marketing/LandingLang';
import { isLang, LANG_COOKIE, type Lang } from '@/lib/i18n';
import { applyLandingOverrides, LANDING_COPY, LANDING_DEFAULT_LANG, LANDING_LANG_COOKIE } from '@/lib/landing-i18n';
import { loadLandingOverrides } from '@/lib/landing-copy-server';
import { publicPageMetadata, SITE_NAME, SITE_URL } from '@/lib/seo';
import '@/styles/landing.css';
import '@/styles/landing-sage.css';
import '@/styles/marketing-typography.css';

export function generateMetadata() {
  return publicPageMetadata('home');
}

/** Tells search engines who runs the site, for the brand panel and sitelinks. */
const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/brand/logo.png`,
      email: 'support@svinamkopa.lv',
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: SITE_NAME,
      url: SITE_URL,
      inLanguage: ['lv', 'en'],
      publisher: { '@id': `${SITE_URL}/#organization` },
    },
  ],
};
/** Handwritten face for the "Real Moments" note beside the hero phones. */
const script = Parisienne({ subsets: ['latin'], weight: '400' });
const API_URL = process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
const FEATURE_ICONS = [Camera, Heart, Smartphone, Lock];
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

async function photoSources(): Promise<(key: string, fallback?: string) => string> {
  let overrides: Record<string, string> = {};
  try {
    // Cached for a minute and capped at 1.5s: this lookup sits in front of the
    // first byte of the landing page, so a slow API must not stall it.
    const response = await fetch(`${API_URL}/platform/marketing/images`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(1500),
    });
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
  const [photo, overrides] = await Promise.all([photoSources(), loadLandingOverrides()]);
  const cookieStore = await cookies();
  const cookieLang = cookieStore.get(LANDING_LANG_COOKIE)?.value ?? cookieStore.get(LANG_COOKIE)?.value;
  const lang: Lang = isLang(cookieLang) ? cookieLang : LANDING_DEFAULT_LANG;
  const c = applyLandingOverrides(LANDING_COPY[lang], overrides[lang]);
  return (
    <LandingLangProvider lang={lang} overrides={overrides[lang]}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }} />
    <SiteLoader label={lang === 'lv' ? 'Ielādē…' : 'Loading…'} />
    {/* The landing page carries its own LV/EN copy, so the site-wide AI translator leaves it alone. */}
    <div className="lp sage-home" id="top" lang={lang} data-no-translate="true">
      <LandingHeader>
        <div className="sage-header-inner">
          <Link href="/" className="sage-brand" aria-label="Svinamkopa home">
              <Image className="sage-brand-logo" src="/brand/svinamkopa-logo.jpeg" alt="svinamkop&#257; lv" width={200} height={200} sizes="(max-width: 620px) 104px, 180px" priority />
            </Link>
          <LandingNavigation />
          <div className="lph-header-actions"><LandingStoreButtons /><LandingLangToggle /><LandingHeaderActions /></div>
        </div>
      </LandingHeader>
      <main>
        <section className="sage-hero" id="home" aria-labelledby="home-title">
          <div className="sage-container sage-hero-inner">
            <div className="sage-hero-copy">
              <p className="sage-eyebrow">{c.hero.eyebrow}</p>
              <h1 id="home-title">{c.hero.title1}<br />{c.hero.title2} <em>{c.hero.titleEm}</em> {c.hero.title3}</h1>
              <p className="sage-description">{c.hero.description}</p>
              <div className="sage-actions">
                <LandingHeroCta className="sage-button" />
                <a className="sage-hero-video-link" href="#how">
                  <span className="sage-play-circle"><Play size={13} fill="currentColor" /></span>
                  <span>{c.hero.watch}</span>
                </a>
              </div>
            </div>
          </div>
          {/* The phones photo runs to the page edge and melts into the cream on its left and bottom. */}
          <div className="sage-hero-scene">
            <PhotoImage
              src={photo('landing-hero', '/marketing/landing/hero-phones.webp')}
              alt={c.hero.phonesAlt}
              fill
              sizes="(max-width: 960px) 100vw, 64vw"
              priority
            />
            <div className={`sage-handwritten-note ${script.className}`} aria-hidden="true">
              <span>{c.hero.note.map((word, index) => <Fragment key={word}>{index > 0 && <br />}{word}</Fragment>)}</span>
              <Heart size={18} />
            </div>
          </div>
        </section>
        <section className="sage-feature-band" id="features" aria-label={c.featuresLabel}>
          <ul className="sage-container sage-features">{c.features.map(({ title, sub }, index) => { const Icon = FEATURE_ICONS[index]; return <li key={title}><Icon aria-hidden="true" /><div><b>{title}</b><span>{sub}</span></div></li>; })}</ul>
        </section>
        <section className="sage-story" id="story" aria-labelledby="story-title">
          <div className="sage-container sage-story-grid">
            <div className="sage-story-art">
              <div className="sage-arch">
                <PhotoImage
                  src={photo('story', '/marketing/wedding/couple-laughing-bw.webp')}
                  alt="Black and white photo of the bride and groom laughing as they walk across the lawn"
                  fill
                  sizes="(max-width: 700px) 75vw, 36vw"
                />
              </div>
              <Botanical />
              <span className="sage-photo-caption">{c.story.caption}</span>
            </div>
            <div className="sage-story-copy">
              <p className="sage-eyebrow">{c.story.eyebrow}</p>
              <h2 id="story-title">{c.story.title1}<br />{c.story.title2}</h2>
              <div className="sage-story-intro">
                <h3 className="sage-story-feature-heading">{c.story.featureHeading}</h3>
                <p className="sage-story-p">{c.story.paragraphs[3]}</p>
                <h3 className="sage-story-feature-heading sage-story-closing">{c.story.featureClosing}</h3>
              </div>
              <div className="sage-story-actions">
                <Link className="sage-button sage-button-outline sage-story-toggle" href="/story">
                  <span>{c.story.readMore}</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
                <a className="sage-story-link-how" href="#how">
                  <span>{c.story.button}</span>
                  <ArrowRight size={13} aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </section>
        <section className="sage-gallery" id="our-gallery" aria-labelledby="gallery-title">
          <div className="sage-container sage-gallery-grid">
            <div className="sage-gallery-copy"><p className="sage-eyebrow">{c.gallery.eyebrow}</p><h2 id="gallery-title">{c.gallery.title1}<br />{c.gallery.title2}</h2><p className="sage-description">{c.gallery.description}</p><a className="sage-button" href="#gallery">{c.gallery.button} <ArrowRight /></a></div>
            <div className="sage-gallery-photos">
              <figure className="sage-gallery-tall"><PhotoImage src={photo('detail', '/marketing/wedding/bride-by-lake.webp')} alt="A bride in her white gown on the lawn beside the lake" fill sizes="(max-width: 700px) 50vw, 26vw" /></figure>
              <figure><PhotoImage src={photo('ribbon-2', '/marketing/wedding/dance-by-lake.webp')} alt="The couple dancing on the grass beside the lake" fill sizes="(max-width: 700px) 50vw, 26vw" /></figure>
              <figure><PhotoImage src={photo('venue', '/marketing/wedding/twirl-by-lake.webp')} alt="The groom twirling the bride by the lake" fill sizes="(max-width: 700px) 50vw, 26vw" /></figure>
              <Botanical />
            </div>
          </div>
          <details className="sage-container sage-more" id="more-moments"><summary>{c.gallery.more} <span aria-hidden="true">+</span></summary><div className="sage-extra-photos">{[
            { key: 'ribbon-1', file: 'couple-seesaw', alt: 'The newlyweds playing on a seesaw in the garden' },
            { key: 'ribbon-3', file: 'couple-hammock', alt: 'The couple laughing together in a hammock' },
            { key: 'ribbon-5', file: 'couple-rowing-boat', alt: 'The groom rowing the bride across the lake' },
          ].map(({ key, file, alt }) => <figure key={key}><PhotoImage src={photo(key, `/marketing/wedding/${file}.webp`)} alt={alt} fill sizes="(max-width: 700px) 90vw, 30vw" /></figure>)}</div></details>
        </section>
        <WeddingMemoriesCollage memories={[
          { src: photo('hero', '/marketing/wedding/couple-embrace.webp'), alt: 'The groom holding the bride close in the garden', caption: c.memories.captions[0] },
          { src: photo('ribbon-1', '/marketing/wedding/couple-laughing.webp'), alt: 'The newlyweds laughing as they walk across the lawn', caption: c.memories.captions[1] },
          { src: photo('detail', '/marketing/wedding/first-dance-garden.webp'), alt: 'The couple dancing under the trees by the lake', caption: c.memories.captions[2] },
          { src: photo('ribbon-2', '/marketing/wedding/champagne-tower.webp'), alt: 'The groom pouring a champagne tower beside the bride', caption: c.memories.captions[3] },
          { src: photo('ribbon-3', '/marketing/wedding/couple-swings.webp'), alt: 'The bride and groom sitting on garden swings', caption: c.memories.captions[4] },
          { src: photo('ribbon-5', '/marketing/wedding/twirl-by-lake.webp'), alt: 'The groom twirling the bride by the lake', caption: c.memories.captions[5] },
          { src: photo('venue', '/marketing/wedding/couple-hammock.webp'), alt: 'The couple laughing together in a hammock', caption: c.memories.captions[6] },
          { src: photo('ribbon-4', '/marketing/wedding/couple-rowing-boat.webp'), alt: 'The groom rowing the bride across the lake', caption: c.memories.captions[7] },
        ]} />
        <section className="sage-packages" id="packages" aria-labelledby="packages-title">
          <Botanical /><div className="sage-container"><div className="sage-section-heading"><p className="sage-eyebrow">{c.packages.eyebrow}</p><h2 id="packages-title">{c.packages.title}</h2><p className="sage-description">{c.packages.description}</p></div><PricingSection /></div>
        </section>
        <section className="sage-how" id="how" aria-labelledby="how-title"><div className="sage-container"><div className="sage-section-heading"><p className="sage-eyebrow">{c.how.eyebrow}</p><h2 id="how-title">{c.how.title}</h2><p className="sage-description">{c.how.description}</p></div><ol className="sage-steps">{c.how.steps.map(({ title, body }, index) => <li key={title}><span>0{index + 1}</span><h3>{title}</h3><p>{body}</p></li>)}</ol></div></section>
        <section className="sage-faq" id="faq" aria-labelledby="faq-title"><div className="sage-container sage-faq-grid"><div><p className="sage-eyebrow">{c.faq.eyebrow}</p><h2 id="faq-title">{c.faq.title1}<br />{c.faq.title2}</h2><p className="sage-description">{c.faq.description}</p></div><div>{c.faq.items.map(item => <details key={item.q}><summary>{item.q}<span aria-hidden="true">+</span></summary><p>{item.a}</p></details>)}</div></div></section>
        <section className="sage-closing" aria-labelledby="closing-title">
          <div className="sage-closing-photo">
            <PhotoImage src={photo('venue', '/marketing/wedding/dance-by-lake.webp')} alt="" fill sizes="100vw" />
          </div>
          <div className="sage-container sage-closing-content">
            <h2 id="closing-title">{c.closing.title1}<br />{c.closing.title2}</h2>
            <p className="sage-description">{c.closing.description1}<br className="sage-closing-break" /> {c.closing.description2}</p>
            <div className="sage-closing-actions">
              <HeroSessionCta />
              <a className="sage-button sage-button-outline" href="#gallery">{c.closing.button} <ArrowRight /></a>
            </div>
          </div>
        </section>
      </main>
      <MarketingFooter copy={c.footer} />
    </div>
    </LandingLangProvider>
  );
}
