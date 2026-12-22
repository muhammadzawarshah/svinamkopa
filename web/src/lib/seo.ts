import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { LANG_COOKIE, isLang, type Lang } from '@/lib/i18n';
import { LANDING_DEFAULT_LANG, LANDING_LANG_COOKIE } from '@/lib/landing-i18n';

/** The public address search engines and shared links should point at. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://svinamkopa.lv').replace(/\/+$/, '');
export const SITE_NAME = 'Svinamkopa';
/** 1200×630 share card, cropped from the landing hero. */
export const OG_IMAGE = { url: '/og-image.jpg', width: 1200, height: 630, alt: 'Svinamkopa' };

/**
 * Public pages that should appear in search, with their copy per language.
 * Latvian is what search engines get: crawlers carry no language cookie, and
 * the product's customers search in Latvian.
 */
export const PUBLIC_PAGES = {
  home: {
    path: '/',
    lv: {
      title: 'Svinamkopa — kāzu mājaslapa un viesu foto albums',
      description:
        'Izveidojiet savu kāzu mājaslapu, sūtiet ielūgumus un savāciet viesu fotogrāfijas un video vienā privātā vietā. Kāzu organizatoriem — rīki visu kāzu plānošanai.',
    },
    en: {
      title: 'Svinamkopa — wedding website and guest photo album',
      description:
        'Create your wedding website, send invitations and collect guest photos and videos in one private space. Tools for wedding organisers to plan every wedding.',
    },
  },
  story: {
    path: '/our-story',
    lv: {
      title: 'Mūsu stāsts — Svinamkopa',
      description:
        'Kā mūsu pašu kāzu plānošana 2026. gada jūlijā iedvesmoja Svinamkopa — mūsdienīgu platformu svinībām un paliekošām atmiņām.',
    },
    en: {
      title: 'Our Story — Svinamkopa',
      description:
        'How planning our own wedding in July 2026 inspired Svinamkopa — a modern platform for extraordinary celebrations and timeless keepsakes.',
    },
  },
  help: {
    path: '/help',
    lv: {
      title: 'Palīdzība un atbalsts — Svinamkopa',
      description:
        'Palīdzība ar Svinamkopa kāzu mājaslapu un lietotni: konts, piekļuve kāzām, augšupielādes un privātuma pieprasījumi.',
    },
    en: {
      title: 'Help and support — Svinamkopa',
      description:
        'Get help with the Svinamkopa wedding website and app, your account, wedding access, uploads and privacy requests.',
    },
  },
  privacy: {
    path: '/privacy-policy',
    lv: {
      title: 'Privātuma politika — Svinamkopa',
      description: 'Kā Svinamkopa vāc, izmanto un aizsargā jūsu personas datus.',
    },
    en: {
      title: 'Privacy Policy — Svinamkopa',
      description: 'How Svinamkopa collects, uses and protects your personal data.',
    },
  },
  terms: {
    path: '/terms-and-conditions',
    lv: {
      title: 'Noteikumi un nosacījumi — Svinamkopa',
      description: 'Noteikumi, kas attiecas uz Svinamkopa mājaslapas, lietotnes un pakalpojumu lietošanu.',
    },
    en: {
      title: 'Terms and Conditions — Svinamkopa',
      description: 'The terms that apply to using the Svinamkopa website, app and services.',
    },
  },
  community: {
    path: '/community-guidelines',
    lv: {
      title: 'Kopienas vadlīnijas — Svinamkopa',
      description: 'Pieņemamās lietošanas politika cieņpilnai un draudzīgai Svinamkopa kopienai.',
    },
    en: {
      title: 'Community Guidelines — Svinamkopa',
      description: 'Acceptable use policy for a respectful, welcoming Svinamkopa community.',
    },
  },
  signup: {
    path: '/signup',
    lv: {
      title: 'Reģistrēties — Svinamkopa',
      description: 'Izveidojiet Svinamkopa kontu un sāciet veidot savu kāzu mājaslapu jau šodien.',
    },
    en: {
      title: 'Sign up — Svinamkopa',
      description: 'Create a Svinamkopa account and start building your wedding website today.',
    },
  },
  login: {
    path: '/login',
    lv: {
      title: 'Pieslēgties — Svinamkopa',
      description: 'Pieslēdzieties savam Svinamkopa kontam.',
    },
    en: {
      title: 'Log in — Svinamkopa',
      description: 'Log in to your Svinamkopa account.',
    },
  },
} as const satisfies Record<string, { path: string; lv: PageCopy; en: PageCopy }>;

type PageCopy = { title: string; description: string };
export type PublicPage = keyof typeof PUBLIC_PAGES;

export async function requestLang(): Promise<Lang> {
  const store = await cookies();
  const value = store.get(LANG_COOKIE)?.value ?? store.get(LANDING_LANG_COOKIE)?.value;
  return isLang(value) ? value : LANDING_DEFAULT_LANG;
}

/** Title, description, canonical address and share card for a public page. */
export async function publicPageMetadata(page: PublicPage): Promise<Metadata> {
  const lang = await requestLang();
  const { path } = PUBLIC_PAGES[page];
  const { title, description } = PUBLIC_PAGES[page][lang];
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      url: path,
      title,
      description,
      locale: lang === 'lv' ? 'lv_LV' : 'en_GB',
      alternateLocale: lang === 'lv' ? ['en_GB'] : ['lv_LV'],
      images: [OG_IMAGE],
    },
    twitter: { card: 'summary_large_image', title, description, images: [OG_IMAGE.url] },
  };
}

/**
 * Areas that must never be indexed: signed-in consoles, and every couple's
 * private wedding pages and guest media. The wedding pages are only marked
 * noindex (not blocked in robots.txt) so crawlers can read that instruction
 * and drop any that were already picked up.
 */
export const PRIVATE_CONSOLES = [
  '/dashboard',
  '/organizer',
  '/superadmin',
  '/admin',
  '/developer',
  '/support',
  '/sales',
  '/finance',
  '/accounts',
  '/checkout',
  '/forgot-password',
  '/reset-password',
];
export const PRIVATE_WEDDING_PAGES = ['/s', '/website', '/gallery', '/memories', '/invite'];
