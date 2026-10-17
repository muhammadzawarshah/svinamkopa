import Image from 'next/image';

/** Width over height of the cut-out mark in `/brand/logo-mark.webp`. */
export const BRAND_LOGO_ASPECT = 1.2745;

/**
 * The Wedding Studio mark: the rose-gold "S" with its heart, on no background.
 *
 * It takes the place of the letter "W" inside each brand lockup (`.lp-seal`,
 * `.au-seal`, `.pf-brand-mark`, the policy brand). The lockup keeps its
 * height; globals.css drops its round fill so the mark stands on its own.
 */
export function BrandLogo({ height = 48, priority = false }: { height?: number; priority?: boolean }) {
  const width = Math.round(height * BRAND_LOGO_ASPECT);
  return (
    <Image
      className="brand-logo-img"
      src="/brand/logo-mark.webp"
      alt=""
      width={width}
      height={height}
      sizes={`${width}px`}
      priority={priority}
    />
  );
}
