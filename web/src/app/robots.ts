import type { MetadataRoute } from 'next';
import { PRIVATE_CONSOLES, SITE_URL } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          ...PRIVATE_CONSOLES,
          // `/marketing/` also holds the landing page's public photos, so only
          // the staff console pages themselves are blocked.
          '/marketing$',
          '/marketing/profile',
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
