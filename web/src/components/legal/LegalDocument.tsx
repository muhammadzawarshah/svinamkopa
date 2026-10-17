import Link from 'next/link';
import { DM_Sans, Italiana } from 'next/font/google';
import { ArrowLeft, ArrowUp, CalendarDays, FileText, HeartHandshake } from 'lucide-react';
import { SiteHomeLink } from '@/components/SiteHomeLink';
import { PolicyContents } from './PolicyContents';
import '@/styles/policy.css';
import { BrandLogo } from '@/components/brand/BrandLogo';

const display = Italiana({ subsets: ['latin'], weight: '400', variable: '--font-policy-display', display: 'swap' });
const body = DM_Sans({ subsets: ['latin'], variable: '--font-policy-body', display: 'swap' });

type PolicySection = { title: string; body: string[]; items?: string[]; after?: string[] };

export function LegalDocument({
  kind,
  title,
  accent,
  intro,
  sections,
}: {
  kind: 'terms' | 'community';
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
    <div className={`${display.variable} ${body.variable} policy-page`} id="policy-top">
      <a className="policy-skip" href="#policy-document">Skip to document</a>
      <header className="policy-header">
        <div className="policy-wrap policy-header-inner">
          <SiteHomeLink className="policy-brand"><span aria-hidden="true"><BrandLogo /></span><span>Wedding Studio<small>Your moments. Forever.</small></span></SiteHomeLink>
          <nav aria-label="Policies" className="policy-tabs">
            <Link href="/terms-and-conditions" aria-current={!community ? 'page' : undefined}>Terms &amp; Conditions</Link>
            <Link href="/community-guidelines" aria-current={community ? 'page' : undefined}>Community Guidelines</Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="policy-hero" aria-labelledby="policy-title">
          <div className="policy-wrap">
            <SiteHomeLink className="policy-back"><ArrowLeft aria-hidden="true" />Back to site</SiteHomeLink>
            <div className="policy-hero-grid">
              <div className="policy-hero-copy">
                <p className="policy-eyebrow">{community ? <HeartHandshake aria-hidden="true" /> : <FileText aria-hidden="true" />} {community ? 'OUR COMMUNITY' : 'THE DETAILS THAT MATTER'}</p>
                <h1 id="policy-title">{title.slice(0, -accent.length)}<em>{accent}</em></h1>
                <p className="policy-intro">{intro}</p>
              </div>
              <div className="policy-meta">
                <span className="policy-meta-icon"><CalendarDays aria-hidden="true" /></span>
                <div><span>Last updated</span><time dateTime="2026-06">June 2026</time></div>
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
          <span>Wedding Studio <span className="policy-footer-dot">&middot;</span> Your moments. Forever.</span>
          <nav aria-label="Policy footer"><Link href="/terms-and-conditions">Terms</Link><Link href="/community-guidelines">Community Guidelines</Link><SiteHomeLink>Return to site <ArrowUp aria-hidden="true" /></SiteHomeLink></nav>
        </div>
      </footer>
    </div>
  );
}
