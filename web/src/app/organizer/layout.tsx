import { DM_Mono, Fraunces, Karla } from 'next/font/google';
import '@/styles/organizer-wedding.css';

/**
 * The organiser surface: the wedding list, one wedding, and the team page.
 *
 * Fonts and the stylesheet are loaded once here rather than per page. They
 * have to run at module scope in a server file to be hashed into the build and
 * self-hosted, and loading them twice would download the same three families
 * again on every navigation between these screens.
 *
 * Fraunces is loaded without a fixed weight so its variable axes travel with
 * it — the couple's names lean on `opsz`, `SOFT` and `WONK`, which a static
 * cut would silently ignore.
 */
const display = Fraunces({
  subsets: ['latin'],
  axes: ['SOFT', 'WONK', 'opsz'],
  style: ['normal', 'italic'],
  variable: '--font-ow-display',
  display: 'swap',
});
const body = Karla({ subsets: ['latin'], variable: '--font-ow-body', display: 'swap' });
const mono = DM_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-ow-mono', display: 'swap' });

export default function OrganizerLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${display.variable} ${body.variable} ${mono.variable}`}>{children}</div>;
}
