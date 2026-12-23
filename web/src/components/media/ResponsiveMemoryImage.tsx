'use client';

import { useState, type ComponentPropsWithoutRef } from 'react';
import { resolveImageVariant, resolveMedia } from '@/lib/config';

type ResponsiveMemoryImageProps = Omit<ComponentPropsWithoutRef<'img'>, 'alt' | 'sizes' | 'src' | 'srcSet'> & {
  src: string;
  alt: string;
  sizes?: string;
};

/** Uses existing 400/800/1600 WebP derivatives and safely falls back to the
 * stored media URL for legacy uploads whose derivatives are unavailable. */
export function ResponsiveMemoryImage({
  src,
  alt,
  sizes = '100vw',
  decoding = 'async',
  onError,
  ...imageProps
}: ResponsiveMemoryImageProps) {
  const [failedVariantSource, setFailedVariantSource] = useState<string | null>(null);
  const original = resolveMedia(src);
  const useOriginal = failedVariantSource === src;

  if (!original) return null;

  const small = resolveImageVariant(src, 400);
  const medium = resolveImageVariant(src, 800);
  const large = resolveImageVariant(src, 1600);

  return (
    // A plain <img>: the srcset points at our own pre-sized upload variants (400/800/1600) and falls back to
    // the original on error, which next/image cannot do for these user uploads.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...imageProps}
      src={useOriginal ? original : medium}
      srcSet={useOriginal ? undefined : `${small} 400w, ${medium} 800w, ${large} 1600w`}
      sizes={useOriginal ? undefined : sizes}
      alt={alt}
      decoding={decoding}
      onError={(event) => {
        if (!useOriginal) setFailedVariantSource(src);
        onError?.(event);
      }}
    />
  );
}
