import Image, { type ImageProps } from 'next/image';
import { isLocalAsset } from '@/lib/config';

/**
 * A marketing photo that the platform owner may have replaced. Shipped files
 * go through the image optimizer; a replacement lives at `/uploads/...`, which
 * is proxied to the API, so it is served as-is.
 */
export function PhotoImage({ src, alt, ...props }: ImageProps & { src: string }) {
  return <Image src={src} alt={alt} unoptimized={!isLocalAsset(src)} {...props} />;
}
