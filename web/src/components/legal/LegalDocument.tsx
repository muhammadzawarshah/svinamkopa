import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, ArrowUp, CalendarDays, FileText, HeartHandshake } from 'lucide-react';
import { SiteHomeLink } from '@/components/SiteHomeLink';
import { PolicyContents } from './PolicyContents';
import '@/styles/policy.css';

type PolicySection = { title: string; body: string[]; items?: string[]; after?: string[] };

function Botanical({ className = '' }: { className?: string }) {
  return (
    <svg className={`policy-botanical ${className}`} viewBox="0 0 180 300" fill="none" aria-hidden="true">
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
    </svg>
  );
}

/**
 * The hero title is two pieces (lead + italic accent), and a word-for-word
 * translation of each piece reads wrong ("Privātums Policy"). Both languages are
 * rendered here and CSS shows the one matching <html lang>, so the title is right
 * on first paint and after the LV/EN switch.
 */
const TITLE_LV: Record<'terms' | 'community' | 'privacy', [string, string]> = {
  privacy: ['Privātuma ', 'politika'],
  terms: ['Noteikumi un ', 'nosacījumi'],
  community: ['Kopienas vadlīnijas ', 'un pieņemamās lietošanas politika'],
};

export function LegalDocument({
  kind,
  title,
  accent,
  intro,
  sections,
}: {
  kind: 'terms' | 'community' | 'privacy';
  title: string;
  accent: string;
  intro: string;
  sections: PolicySection[];
}) {
  const community = kind === 'community';
  const relatedHref = community ? '/terms-and-conditions' : '/community-guidelines';
  const relatedTitle = community ? 'Terms and Conditions' : 'Community Guidelines and Acceptable Use Policy';
  const anchors = sections.map((section, index) => ({
    id: `${kind}-${index + 1}-${section.title.replace(/^\d+\.\s*/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`,
    title: section.title,
  }));
  const paragraph = (text: string) => (
    <p key={text}>{/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? <a href={`mailto:${text}`}>{text}</a> : text}</p>
  );

  return (
    <div className="policy-page" id="policy-top">
      <a className="policy-skip" href="#policy-document">Skip to document</a>
      <header className="policy-header">
        <div className="policy-wrap policy-header-inner">
          <SiteHomeLink className="policy-brand">
            <span className="policy-seal" aria-hidden="true">
              <Image
                className="policy-brand-logo"
                src="/brand/svinamkopa-logo.jpeg"
                alt="svinamkopā lv"
                width={54}
                height={54}
                sizes="54px"
                priority
              />
            </span>
            <span>Svinamkopa<small>Your wedding. Our passion.</small></span>
          </SiteHomeLink>
          <nav aria-label="Policies" className="policy-tabs">
            <Link href="/terms-and-conditions" aria-current={!community ? 'page' : undefined}>Terms &amp; Conditions</Link>
            <Link href="/community-guidelines" aria-current={community ? 'page' : undefined}>Community Guidelines</Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="policy-hero" aria-labelledby="policy-title">
          <Botanical className="policy-hero-leaves" />
          <div className="policy-wrap">
            <SiteHomeLink className="policy-back"><ArrowLeft aria-hidden="true" />Back to home</SiteHomeLink>
            <div className="policy-hero-grid">
              <div className="policy-hero-copy">
                <p className="policy-eyebrow">{community ? <HeartHandshake aria-hidden="true" /> : <FileText aria-hidden="true" />} {community ? 'OUR COMMUNITY' : 'THE DETAILS THAT MATTER'}</p>
                <h1 id="policy-title">
                  <span className="policy-title-en" lang="en" data-no-translate="true">{title.slice(0, -accent.length)}<em>{accent}</em></span>
                  <span className="policy-title-lv" lang="lv" data-no-translate="true">{TITLE_LV[kind][0]}<em>{TITLE_LV[kind][1]}</em></span>
                </h1>
                <p className="policy-intro">{intro}</p>
              </div>
              <div className="policy-meta">
                <span className="policy-meta-icon"><CalendarDays aria-hidden="true" /></span>
                <div><span>Last updated</span><time dateTime="2026-11">November 2026</time></div>
                <p>{sections.length} sections<span aria-hidden="true"> &middot; </span>Easy to navigate</p>
              </div>
            </div>
          </div>
        </section>

        <div className="policy-wrap policy-layout">
          <PolicyContents sections={anchors} relatedHref={relatedHref} relatedTitle={relatedTitle} />
          <div>
            <section className="policy-document" id="policy-document" tabIndex={-1} aria-label={`${title} content`}>
              {sections.map((section, index) => (
                <article key={section.title} id={anchors[index].id} className="policy-article" aria-labelledby={`${anchors[index].id}-title`}>
                  <h2 id={`${anchors[index].id}-title`}>{section.title}</h2>
                  {section.body.map(paragraph)}
                  {section.items && <ul>{section.items.map((item) => <li key={item}>{item}</li>)}</ul>}
                  {section.after?.map(paragraph)}
                </article>
              ))}
            </section>
            <div className="policy-document-end"><span>End of document</span><a href="#policy-top">Back to top <ArrowUp aria-hidden="true" /></a></div>
          </div>
        </div>
      </main>

      <footer className="policy-footer">
        <div className="policy-wrap policy-footer-inner">
          <span>Svinamkopa <span className="policy-footer-dot">&middot;</span> Your moments. Forever.</span>
          <nav aria-label="Policy footer"><Link href="/terms-and-conditions">Terms</Link><Link href="/community-guidelines">Community Guidelines</Link><SiteHomeLink>Return to home <ArrowUp aria-hidden="true" /></SiteHomeLink></nav>
        </div>
      </footer>
    </div>
  );
}
