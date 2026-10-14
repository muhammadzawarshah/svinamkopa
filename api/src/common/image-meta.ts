import sharp from 'sharp';
import { encode } from 'blurhash';
import { dirname, join, parse } from 'path';

export type ImageMeta = { width?: number; height?: number; blurhash?: string };

/** 400/800/1600w webp derivatives (brief section 11) — grid tiles use 400,
 *  collage uses 800, lightbox uses 1600. Quality values match the brief's
 *  sharp snippet exactly. */
const DERIVATIVE_SIZES: Array<{ suffix: string; width: number; quality: number }> = [
  { suffix: '400', width: 400, quality: 72 },
  { suffix: '800', width: 800, quality: 78 },
  { suffix: '1600', width: 1600, quality: 80 },
];

/**
 * Where a derivative for `originalFileName` at a given size lives — same
 * directory, same base name, `-{size}.webp` suffix. No new DB columns store
 * these: a consumer that only has the stored `fileUrl`/`mediaUrl` (e.g.
 * `/uploads/abc.jpg`) derives the same path by calling this with each size.
 */
export function derivativeFileName(originalFileName: string, suffix: string): string {
  const { name } = parse(originalFileName);
  return `${name}-${suffix}.webp`;
}

/**
 * Real dimensions + a tiny blur placeholder + three webp derivatives (see
 * `DERIVATIVE_SIZES`) for a saved image file. `.rotate()` with no argument
 * bakes in the EXIF orientation tag before every read — without it, a
 * portrait phone photo reports landscape width/height (so the grid reserves
 * the wrong aspect box) and every derivative renders sideways.
 *
 * Non-fatal in two tiers: unreadable/unsupported files (e.g. videos) return
 * {} same as before; if dimensions/blurhash succeed but derivative writing
 * fails partway (e.g. disk full, corrupt source past the header), the
 * dimensions/blurhash that did succeed are still returned rather than the
 * whole call failing.
 */
export async function computeImageMeta(filePath: string): Promise<ImageMeta> {
  let width: number | undefined;
  let height: number | undefined;
  let blurhash: string | undefined;

  try {
    // sharp's `.metadata()` reports raw stored width/height regardless of
    // whether `.rotate()` is chained beforehand — verified empirically,
    // `.rotate()` only affects pixel-producing operations (resize/toBuffer/
    // toFile), not the metadata shortcut. EXIF orientations 5–8 (Orientation
    // tag) mean a 90°/270° turn is needed to display upright, which swaps
    // which dimension is "width" — so that's done by hand here.
    const metadata = await sharp(filePath).metadata();
    if (!metadata.width || !metadata.height) return {};
    const swapped = metadata.orientation !== undefined && metadata.orientation >= 5 && metadata.orientation <= 8;
    width = swapped ? metadata.height : metadata.width;
    height = swapped ? metadata.width : metadata.height;

    const { data, info } = await sharp(filePath)
      .rotate()
      .resize(32, 32, { fit: 'inside' })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    blurhash = encode(new Uint8ClampedArray(data), info.width, info.height, 4, 4);
  } catch {
    return {};
  }

  try {
    const dir = dirname(filePath);
    const { base } = parse(filePath);
    await Promise.all(
      DERIVATIVE_SIZES.map(({ suffix, width: targetWidth, quality }) =>
        sharp(filePath)
          .rotate()
          .resize({ width: targetWidth, withoutEnlargement: true })
          .webp({ quality })
          .toFile(join(dir, derivativeFileName(base, suffix))),
      ),
    );
  } catch {
    // Dimensions/blurhash computed above are still returned even if
    // derivative generation itself fails for this file.
  }

  return { width, height, blurhash };
}
