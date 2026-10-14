import { DM_Mono, Fraunces, Inter, Karla, Playfair_Display } from 'next/font/google';
import '@/styles/landing.css';

/**
 * The marketing surface. Loads the same three families the organiser console
 * uses — the palette and type scale come from studio-tokens.css, which both
 * import, so there is one definition of the look rather than two.
 */
const display = Fraunces({
  subsets: ['latin'],
  axes: ['SOFT', 'WONK', 'opsz'],
  style: ['normal', 'italic'],
  variable: '--font-ow-display',
  display: 'swap',
});
const body = Karla({ subsets: ['latin'], variable: '--font-ow-body', display: 'swap' });
// The redesigned header, hero, feature strip and steps (landing-hero.css).
const heroDisplay = Playfair_Display({
  subsets: ['latin'],
  weight: ['500', '700'],
  style: ['normal', 'italic'],
  variable: '--font-lph-display',
  display: 'swap',
});
const heroBody = Inter({ subsets: ['latin'], variable: '--font-lph-body', display: 'swap' });
const mono = DM_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-ow-mono', display: 'swap' });

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${display.variable} ${body.variable} ${mono.variable} ${heroDisplay.variable} ${heroBody.variable}`}>{children}</div>;
}
