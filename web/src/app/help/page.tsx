import type { Metadata } from 'next';
import { publicPageMetadata } from '@/lib/seo';
import Link from 'next/link';
import { Mail, MessageCircle, ArrowLeft } from 'lucide-react';

export function generateMetadata(): Promise<Metadata> {
  return publicPageMetadata('help');
}

const questions = [
  ['Signing in', 'Use the email address you registered with. If a sign-in code is requested, check your inbox and spam folder. You can request a fresh code from the sign-in screen. Use “Forgot password?” to reset your password.'],
  ['Joining a wedding', 'Ask the couple or wedding organiser for their wedding code, then choose Guest in the app to join their celebration.'],
  ['Photos and videos', 'Check your internet connection and allow access to the photos you want to share. Contact us if an upload fails, and include the error message and your device model.'],
  ['Account deletion and privacy', 'You can request account deletion through the account settings in the app. For help with deletion, personal data, or content you want removed, email our support team.'],
];

export default function HelpPage() {
  return (
    <main style={{ minHeight: '100vh', background: '#fcfaf6', color: '#34463a', padding: '48px 24px' }}>
      <div style={{ maxWidth: 840, margin: '0 auto' }}>
        <Link href="/" style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><ArrowLeft size={18} /> Svinamkopa home</Link>
        <header style={{ margin: '56px 0 32px' }}>
          <p style={{ letterSpacing: '.18em', fontSize: 12 }}>SVINAMKOPA SUPPORT</p>
          <h1 style={{ fontSize: 'clamp(36px, 7vw, 56px)', margin: '16px 0' }}>How can we help?</h1>
          <p>Help with your wedding, your account, and the Svinamkopa website and iOS app.</p>
        </header>
        <section aria-labelledby="contact-title" style={{ background: '#edf0e5', padding: 28, borderRadius: 20, marginBottom: 32 }}>
          <h2 id="contact-title">Contact our team</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center', margin: '12px 0' }}>
            <a href="mailto:abbz@gmx.co.uk?subject=Svinamkopa%20Support" style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 19 }}><Mail size={21} /> abbz@gmx.co.uk</a>
            <a href="https://wa.me/37126418961?text=Hi%20Svinamkopa%20Support%2C%20I%20need%20help." target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 9, fontSize: 16, fontWeight: 600, background: '#25d366', color: '#ffffff', padding: '10px 18px', borderRadius: 999, textDecoration: 'none' }}><MessageCircle size={19} /> WhatsApp: +371 26418961</a>
          </div>
          <p>Please include your account email, a description of the issue, and your device and app version. A screenshot can help us understand the problem. Never send your password or sign-in code.</p>
          <p>You do not need to sign in to contact us.</p>
        </section>
        <section aria-label="Common questions">
          {questions.map(([title, body]) => <article key={title} style={{ padding: '22px 0', borderBottom: '1px solid #dedfd5' }}><h2 style={{ fontSize: 22, marginBottom: 12 }}>{title}</h2><p style={{ lineHeight: 1.8 }}>{body}</p></article>)}
        </section>
        <nav aria-label="Support links" style={{ display: 'flex', flexWrap: 'wrap', gap: 24, marginTop: 36 }}>
          <Link href="/privacy-policy">Privacy Policy</Link><Link href="/terms-and-conditions">Terms and Conditions</Link><Link href="/community-guidelines">Community Guidelines</Link>
        </nav>
      </div>
    </main>
  );
}
