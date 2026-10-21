import Image from 'next/image';

/** Width over height of the circular emblem in `/brand/svinamkopa-logo.jpeg`. */
export const BRAND_LOGO_ASPECT = 1;

/**
 * The Svinamkopa circular brand emblem (`/brand/svinamkopa-logo.jpeg`),
 * shared across product headers, sidebars, checkout, invites, and modals.
 */
export function BrandLogo({ height = 42, priority = false }: { height?: number; priority?: boolean }) {
  const width = Math.round(height * BRAND_LOGO_ASPECT);
  return (
    <Image
      className="brand-logo-img"
      src="/brand/svinamkopa-logo.jpeg"
      alt="svinamkopā lv"
      width={width}
      height={height}
      sizes={`${width}px`}
      priority={priority}
    />
  );
}
