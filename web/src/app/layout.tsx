import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { Cormorant_Garamond, Fraunces, DM_Sans } from 'next/font/google';
import { WeddingLogoProvider } from '@/components/brand/WeddingLogo';
import { SubscriberNavigationGuard } from '@/components/platform/SubscriberNavigationGuard';
import { AccessGate } from '@/components/AccessGate';
import { SupportAssistant } from '@/components/SupportAssistant';
import { LanguageProvider } from '@/components/LanguageProvider';
import { LANG_COOKIE, isLang, type Lang } from '@/lib/i18n';
import { LANDING_DEFAULT_LANG, LANDING_LANG_COOKIE } from '@/lib/landing-i18n';
import { OG_IMAGE, SITE_NAME, SITE_URL } from '@/lib/seo';
import './globals.css';
import '@/styles/workspace.css';
const serif = Cormorant_Garamond({ subsets: ['latin', 'latin-ext'], variable: '--font-serif', weight: ['400', '500', '600'], style: ['normal', 'italic'], display: 'swap' });
const sans = DM_Sans({ subsets: ['latin', 'latin-ext'], variable: '--font-sans', weight: ['400', '500', '600'], display: 'swap' });
/** Fraunces — optical-size display face used for the superadmin section headings. */
const fraunces = Fraunces({ subsets: ['latin', 'latin-ext'], variable: '--font-fraunces', weight: ['400', '600', '700'], display: 'swap', preload: false });
/**
 * The fallback title, used by the product pages (pricing, dashboards) and by
 * anything that has not resolved a wedding yet. The wedding-site pages below
 * override it with the actual couple's names through `generateMetadata` —
 * hardcoding one couple here meant every customer's browser tab, and every
 * link they shared, carried somebody else's wedding.
 */
export const metadata: Metadata = {
  // Resolves relative canonical / share-image URLs to the public domain.
  metadataBase: new URL(SITE_URL),
  title: SITE_NAME,
  description: 'Kāzu mājaslapa un viesu fotogrāfiju albums vienā privātā vietā.',
  applicationName: SITE_NAME,
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: SITE_NAME, statusBarStyle: 'default' },
  openGraph: { type: 'website', siteName: SITE_NAME, locale: 'lv_LV', images: [OG_IMAGE] },
  twitter: { card: 'summary_large_image', images: [OG_IMAGE.url] },
  formatDetection: { telephone: false, email: false, address: false },
  // The site translates itself (LV/EN). Browser auto-translate would rewrite the
  // LV button to "EN" and fight our own translation, so it is switched off.
  other: { google: 'notranslate' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#fafbf6',
};
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const cookieLang = cookieStore.get(LANG_COOKIE)?.value ?? cookieStore.get(LANDING_LANG_COOKIE)?.value;
  const initialRole = cookieStore.get('platform-role')?.value;
  const lang: Lang = isLang(cookieLang) ? cookieLang : LANDING_DEFAULT_LANG;
  return (
    <html lang={lang} translate="no">
      <body className={`${serif.variable} ${sans.variable} ${fraunces.variable}`}>
        <LanguageProvider initial={lang}>
          <WeddingLogoProvider><SubscriberNavigationGuard initialRole={initialRole}><AccessGate>{children}</AccessGate><SupportAssistant /></SubscriberNavigationGuard></WeddingLogoProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
