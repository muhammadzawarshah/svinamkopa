import Image from 'next/image';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { ArrowRight, Heart } from 'lucide-react';
import { LandingHeader } from '@/components/marketing/LandingHeader';
import { LandingNavigation } from '@/components/marketing/LandingNavigation';
import { MarketingFooter } from '@/components/marketing/MarketingFooter';
import { LandingLangProvider, LandingLangToggle, LandingStoreButtons } from '@/components/marketing/LandingLang';
import { LandingHeaderActions } from '@/components/marketing/SessionNav';
import { isLang, LANG_COOKIE, type Lang } from '@/lib/i18n';
import { applyLandingOverrides, LANDING_COPY, LANDING_DEFAULT_LANG, LANDING_LANG_COOKIE } from '@/lib/landing-i18n';
import { loadLandingOverrides } from '@/lib/landing-copy-server';
import { STORY_DATA } from '@/lib/story-page-data';
import '@/styles/landing.css';
import '@/styles/landing-sage.css';
import '@/styles/marketing-typography.css';
import '@/styles/story-page.css';

export const metadata = {
  title: 'Our Story • Svinamkopa',
  description: 'How planning our own wedding in July 2026 inspired Svinamkopa — a modern platform for extraordinary celebrations and timeless keepsakes.',
};

export default async function OurStoryPage() {
  const cookieStore = await cookies();
  const cookieLang = cookieStore.get(LANDING_LANG_COOKIE)?.value ?? cookieStore.get(LANG_COOKIE)?.value;
  const lang: Lang = isLang(cookieLang) ? cookieLang : LANDING_DEFAULT_LANG;
  const content = STORY_DATA[lang === 'lv' ? 'lv' : 'en'];
  const overrides = (await loadLandingOverrides())[lang];
  const copy = applyLandingOverrides(LANDING_COPY[lang], overrides);

  return (
    <LandingLangProvider lang={lang} overrides={overrides}>
      <div className="lp sage-home story-page" id="top" lang={lang} data-no-translate="true">
        {/* Header matching landing page */}
        <LandingHeader>
          <div className="sage-header-inner">
            <Link href="/" className="sage-brand" aria-label="Svinamkopa home">
              <Image
                className="sage-brand-logo"
                src="/brand/svinamkopa-logo.jpeg"
                alt="svinamkopā lv"
                width={200}
                height={200}
                sizes="(max-width: 620px) 104px, 180px"
                priority
              />
            </Link>
            <LandingNavigation base="/" />
            <div className="lph-header-actions">
              <LandingStoreButtons />
              <LandingLangToggle />
              <LandingHeaderActions />
            </div>
          </div>
        </LandingHeader>

        <main>
          {/* Hero Section */}
          <section className="story-hero">
            <div className="story-container">
              <span className="story-hero-eyebrow">{content.hero.eyebrow}</span>
              <h1 className="story-hero-title">
                {content.hero.title1} <em>{content.hero.title2}</em>
              </h1>
              <p className="story-hero-subtitle">{content.hero.subtitle}</p>

              {/* Showcase Hero Photos */}
              <div className="story-hero-gallery">
                <div className="story-hero-arch-card">
                  <div className="story-hero-arch">
                    <Image
                      src="/marketing/wedding/exchanging-rings.webp"
                      alt="Bride and groom exchanging rings at the ceremony"
                      fill
                      sizes="(max-width: 900px) 90vw, 45vw"
                      priority
                    />
                  </div>
                  <span className="story-hero-caption">{content.hero.note}</span>
                </div>

                <div className="story-hero-secondary-card">
                  <div className="story-hero-secondary-img">
                    <Image
                      src="/marketing/wedding/couple-seesaw.webp"
                      alt="Bride and groom playing on a seesaw in the garden"
                      fill
                      sizes="(max-width: 900px) 90vw, 40vw"
                    />
                  </div>
                  <span className="story-hero-caption">
                    {lang === 'lv' ? 'Smiekli, rotaļas un kopība' : 'Laughter, play and togetherness'}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Curated Story Chapters */}
          <div className="story-container">
            <div className="story-chapters">
              {content.chapters.map((chapter, idx) => {
                const isReversed = idx % 2 === 1;
                return (
                  <article
                    key={chapter.number}
                    className={`story-chapter ${isReversed ? 'is-reversed' : ''}`}
                    aria-labelledby={`chapter-${chapter.number}-title`}
                  >
                    <div className="story-chapter-copy">
                      <div className="story-chapter-header">
                        <span className="story-chapter-num">{chapter.number}</span>
                        <span className="story-chapter-eyebrow">{chapter.eyebrow}</span>
                      </div>
                      <h2 id={`chapter-${chapter.number}-title`} className="story-chapter-title">
                        {chapter.title}
                      </h2>
                      <div className="story-chapter-paragraphs">
                        {chapter.paragraphs.map((p, pIdx) => (
                          <p key={pIdx} className="story-chapter-p">
                            {p}
                          </p>
                        ))}
                      </div>
                      {chapter.quote && (
                        <blockquote className="story-chapter-quote">
                          &ldquo;{chapter.quote}&rdquo;
                        </blockquote>
                      )}
                    </div>

                    <div className="story-chapter-visuals">
                      <div className="story-card-primary">
                        <div className="story-img-wrap">
                          <Image
                            src={chapter.primaryImage.src}
                            alt={chapter.primaryImage.alt}
                            style={{ objectPosition: chapter.primaryImage.position }}
                            fill
                            sizes="(max-width: 768px) 90vw, 42vw"
                          />
                        </div>
                        {chapter.primaryImage.caption && (
                          <span className="story-card-caption">{chapter.primaryImage.caption}</span>
                        )}
                      </div>

                      {chapter.secondaryImage && (
                        <div className="story-card-secondary">
                          <div className="story-img-wrap">
                            <Image
                              src={chapter.secondaryImage.src}
                              alt={chapter.secondaryImage.alt}
                              style={{ objectPosition: chapter.secondaryImage.position }}
                              fill
                              sizes="(max-width: 768px) 75vw, 32vw"
                            />
                          </div>
                          {chapter.secondaryImage.caption && (
                            <span className="story-card-caption">{chapter.secondaryImage.caption}</span>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          {/* Highlight Motto Banner */}
          <section className="story-container">
            <div className="story-highlight-banner">
              <div className="story-highlight-inner">
                <Heart size={28} style={{ margin: '0 auto 16px', opacity: 0.85 }} aria-hidden="true" />
                <blockquote className="story-highlight-quote">
                  {lang === 'lv'
                    ? '„Mēs palīdzam radīt maģiju. Jūs saglabājat atmiņas. Mūžīgi.“'
                    : '“We help create the magic. You keep the memories. Forever.”'}
                </blockquote>
                <span className="story-highlight-author">
                  {lang === 'lv' ? 'Svinamkopa dibinātāji' : 'Svinamkopa Founders'}
                </span>
              </div>
            </div>
          </section>

          {/* Bottom Call to Action Section */}
          <section className="story-cta-section">
            <div className="story-container">
              <div className="story-cta-box">
                <span className="story-cta-eyebrow">{content.cta.eyebrow}</span>
                <h2 className="story-cta-title">{content.cta.title}</h2>
                <p className="story-cta-desc">{content.cta.description}</p>
                <div className="story-cta-actions">
                  <Link href="/#packages" className="story-btn-primary">
                    <span>{content.cta.primaryBtn}</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                  <Link href="/" className="story-btn-secondary">
                    <span>{content.cta.secondaryBtn}</span>
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </main>

        <MarketingFooter copy={copy.footer} />
      </div>
    </LandingLangProvider>
  );
}
