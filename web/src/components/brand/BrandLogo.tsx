'use client';

import { useState } from 'react';
import Image from 'next/image';
import { resolveMedia } from '@/lib/config';

/** Width over height of the circular emblem in `/brand/svinamkopa-logo.jpeg`. */
export const BRAND_LOGO_ASPECT = 1;

/**
 * The Svinamkopa circular brand emblem (`/brand/svinamkopa-logo.jpeg`),
 * shared across product headers, sidebars, checkout, invites, and modals.
 */
export function BrandLogo({ height = 42, priority = false, logoUrl }: { height?: number; priority?: boolean; logoUrl?: string | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  const customLogo = logoUrl && failed !== logoUrl ? logoUrl : null;
  const width = Math.round(height * BRAND_LOGO_ASPECT);
  return (
    <Image
      className="brand-logo-img"
      data-custom-logo={!!customLogo || undefined}
      src={customLogo ? resolveMedia(customLogo) : '/brand/svinamkopa-logo.jpeg'}
      unoptimized={!!customLogo}
      onError={() => setFailed(logoUrl ?? null)}
      alt="svinamkopā lv"
      width={width}
      height={height}
      sizes={`${width}px`}
      priority={priority}
    />
  );
}
