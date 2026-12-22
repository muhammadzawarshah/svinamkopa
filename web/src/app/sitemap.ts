import type { MetadataRoute } from 'next';
import { PUBLIC_PAGES, SITE_URL } from '@/lib/seo';

const PRIORITY: Partial<Record<keyof typeof PUBLIC_PAGES, number>> = {
  home: 1,
  story: 0.7,
  signup: 0.6,
  help: 0.5,
};

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return (Object.keys(PUBLIC_PAGES) as (keyof typeof PUBLIC_PAGES)[])
    .filter((page) => page !== 'login')
    .map((page) => ({
      url: `${SITE_URL}${PUBLIC_PAGES[page].path === '/' ? '' : PUBLIC_PAGES[page].path}`,
      lastModified,
      changeFrequency: page === 'home' ? 'weekly' : 'monthly',
      priority: PRIORITY[page] ?? 0.3,
    }));
}
