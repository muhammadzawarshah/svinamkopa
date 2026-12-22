import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Svinamkopa',
    short_name: 'Svinamkopa',
    description: 'Your wedding website and shared memories.',
    // Omit start_url so installation keeps the current page, including wedding
    // tenant parameters, instead of sending every guest to the marketing page.
    scope: '/',
    display: 'standalone',
    background_color: '#fafbf6',
    theme_color: '#fafbf6',
    icons: [
      { src: '/brand/app-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  };
}
