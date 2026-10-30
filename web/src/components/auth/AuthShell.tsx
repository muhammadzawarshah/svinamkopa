import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, Heart, LockKeyhole } from 'lucide-react';
import { SiteLangSwitch } from '@/components/LanguageProvider';
import { PhotoImage } from '@/components/marketing/PhotoImage';

const PRODUCT_NAME = 'Svinamkopa';

function Botanical({ className = '' }: { className?: string }) {
  return (
    <svg className={`au-botanical ${className}`} viewBox="0 0 180 300" fill="none" aria-hidden="true">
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

/** Shared frame for sign-in, signup and password recovery. */
export function AuthShell({
  photo,
  line,
  label,
  children,
}: {
  photo: string;
  line: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="au">
      <aside className="au-panel" aria-hidden="true">
        <PhotoImage src={photo} alt="" fill priority sizes="(max-width: 900px) 1px, 48vw" />
        <div className="au-panel-inner">
          <Link href="/" className="au-brand" tabIndex={-1}>
            <span className="au-seal">
              <Image
                className="au-brand-logo"
                src="/brand/svinamkopa-logo.jpeg"
                alt="svinamkopā lv"
                width={52}
                height={52}
                sizes="52px"
                priority
              />
            </span>
            <span>{PRODUCT_NAME}<small>Your wedding. Our passion.</small></span>
          </Link>
          <div className="au-panel-foot">
            <span className="au-handwritten">Real moments.<br />Real love.<Heart /></span>
            <p className="au-panel-kicker">THE BEGINNING OF YOUR FOREVER</p>
            <p className="au-panel-line">{line}</p>
            <p className="au-panel-label"><span />{label}</p>
          </div>
        </div>
      </aside>

      <main className="au-side">
        <Botanical className="au-side-leaves" />
        <div className="au-topbar">
          <Link href="/" className="au-mobile-brand">
            <span className="au-seal" aria-hidden="true">
              <Image
                className="au-brand-logo"
                src="/brand/svinamkopa-logo.jpeg"
                alt="svinamkopā lv"
                width={42}
                height={42}
                sizes="42px"
              />
            </span>
            <span>{PRODUCT_NAME}</span>
          </Link>
          <Link href="/" className="au-back"><ArrowLeft aria-hidden="true" />Back to home</Link>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}>
            <SiteLangSwitch />
            <span className="au-safe"><LockKeyhole aria-hidden="true" />Private &amp; secure</span>
          </div>
        </div>
        <div className="au-form">{children}</div>
      </main>
    </div>
  );
}

export function AuthLegal() {
  return (
    <p className="au-legal">
      By continuing you agree to our{' '}
      <Link href="/terms-and-conditions">Terms</Link> and{' '}
      <Link href="/community-guidelines">Guidelines</Link>.
    </p>
  );
}
