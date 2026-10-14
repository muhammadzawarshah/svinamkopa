import { DM_Mono, Fraunces, Karla } from 'next/font/google';
import '@/styles/auth.css';

/**
 * The auth screens: sign in, create account, and the two password-reset steps.
 * A route group, so the four share one font load and one stylesheet without
 * changing any of their URLs.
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

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${display.variable} ${body.variable} ${mono.variable}`}>{children}</div>;
}
