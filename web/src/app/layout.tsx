import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Cormorant_Garamond, Fraunces, Karla, Montserrat, Playfair_Display } from 'next/font/google';
import { WeddingLogoProvider } from '@/components/brand/WeddingLogo';
import { SubscriberNavigationGuard } from '@/components/platform/SubscriberNavigationGuard';
import { AccessGate } from '@/components/AccessGate';
import { LanguageProvider } from '@/components/LanguageProvider';
import { LANG_COOKIE, isLang, type Lang } from '@/lib/i18n';
import './globals.css';
import '@/styles/workspace.css';
const serif = Cormorant_Garamond({ subsets: ['latin'], variable: '--font-serif', weight: ['400', '500', '600', '700'] });
const sans = Montserrat({ subsets: ['latin'], variable: '--font-sans', weight: ['400', '500', '600', '700'] });
/** Fraunces — optical-size display face used for the superadmin section headings. */
const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-fraunces', weight: ['400', '600', '700'] });
/**
 * Playfair Display — the landing page's display face. Italic is loaded on
 * purpose: the headline sets its last phrase in a true italic, and a browser's
 * synthetic slant of a high-contrast serif looks obviously wrong at 56px.
 */
const playfair = Playfair_Display({
  subsets: ['latin'],
  variable: '--font-display',
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
});
/** Karla — humanist sans used for the superadmin console body copy. */
const karla = Karla({ subsets: ['latin'], variable: '--font-karla', weight: ['400', '500', '600', '700'] });
/**
 * The fallback title, used by the product pages (pricing, dashboards) and by
 * anything that has not resolved a wedding yet. The wedding-site pages below
 * override it with the actual couple's names through `generateMetadata` —
 * hardcoding one couple here meant every customer's browser tab, and every
 * link they shared, carried somebody else's wedding.
 */
export const metadata: Metadata = {
  title: 'Wedding Studio',
  description: 'Wedding websites and shared guest memories, for every couple.',
};
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const cookieLang = cookieStore.get(LANG_COOKIE)?.value;
  const initialRole = cookieStore.get('platform-role')?.value;
  const lang: Lang = isLang(cookieLang) ? cookieLang : 'en';
  return (
    <html lang={lang}>
      <body className={`${serif.variable} ${sans.variable} ${fraunces.variable} ${karla.variable} ${playfair.variable}`}>
        <LanguageProvider initial={lang}>
          <WeddingLogoProvider><SubscriberNavigationGuard initialRole={initialRole}><AccessGate>{children}</AccessGate></SubscriberNavigationGuard></WeddingLogoProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
