const mediaBase = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api').replace(/\/api$/, '');
/** MediaMTX HLS server (deploy/mediamtx.yml). Proxied so the stream is served
 *  from the site's own origin — same protocol, no CORS, no extra public port. */
const streamOrigin = process.env.STREAM_ORIGIN ?? 'http://localhost:8888';

/** @type {import('next').NextConfig} */
const nextConfig = {
  /**
   * Images are resized and re-encoded per screen by /_next/image, so a phone
   * downloads a ~40KB photo instead of the 300KB+ original. Owner-uploaded
   * `/uploads/...` images are proxied to the API and pass `unoptimized`
   * where they are rendered.
   */
  images: { minimumCacheTTL: 604800 },
  /**
   * The dev-only build indicator sits in the bottom-left corner, which is
   * where the owner's "Site setup / Memories / Dashboard" chip lives — it
   * covered the first link and made the chip look broken in development,
   * while production (no indicator) was fine. Remove this line to bring the
   * indicator back.
   */
  devIndicators: false,
  async headers() {
    return [
      // Signed-in consoles and every couple's private wedding pages stay out
      // of search results (mirrors PRIVATE_CONSOLES / PRIVATE_WEDDING_PAGES
      // in src/lib/seo.ts). `:path*` also matches the bare prefix.
      ...[
        '/dashboard', '/organizer', '/superadmin', '/admin', '/developer', '/support',
        '/sales', '/finance', '/accounts', '/checkout', '/forgot-password', '/reset-password',
        '/marketing', '/marketing/profile',
        '/s', '/website', '/gallery', '/memories', '/invite',
      ].map(prefix => ({
        source: prefix === '/marketing' ? prefix : `${prefix}/:path*`,
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      })),
      {
        source: '/banner.jpg',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
      },
      {
        source: '/banner.webp',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
      },
      // Shipped artwork. Next serves /public with max-age=0, so without this
      // every visit re-checks every logo, icon and photo with the server.
      ...['/marketing/:path*', '/brand/:path*', '/images/:path*'].map(source => ({
        source,
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
      })),
      {
        source: '/couple.jpeg',
        headers: [{ key: 'Cache-Control', value: 'private, max-age=3600, stale-while-revalidate=86400' }],
      },
    ];
  },
  async rewrites() {
    return [
      {
        // Short public link for the Latvian product overview (kept in uploads/pitch).
        source: '/product-overview-lv.pdf',
        destination: `${mediaBase}/uploads/pitch/product-overview-lv.pdf`,
      },
      {
        source: '/product-overview-lv.pptx',
        destination: `${mediaBase}/uploads/pitch/product-overview-lv.pptx`,
      },
      {
        source: '/product-overview-en.pdf',
        destination: `${mediaBase}/uploads/pitch/product-overview-en.pdf`,
      },
      {
        source: '/product-overview-en.pptx',
        destination: `${mediaBase}/uploads/pitch/product-overview-en.pptx`,
      },
      {
        source: '/uploads/:path*',
        destination: `${mediaBase}/uploads/:path*`,
      },
      {
        source: '/live-stream/:path*',
        // Without cookieCheck=1 MediaMTX answers the first playlist request with a
        // redirect to its own root (/<key>/index.m3u8), which drops /live-stream/.
        destination: `${streamOrigin}/:path*?cookieCheck=1`,
      },
    ];
  },
};
export default nextConfig;
