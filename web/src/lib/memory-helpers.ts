import type { GalleryItem, GuestUpload } from './types';

/** Attribution shown for admin-curated gallery photos (they have no submitter). */
export const GALLERY_ATTRIBUTION = 'The Couple';

/** Normalises an admin-curated gallery photo into the same shape as a guest
 *  upload, so it can render in the same memories chapter grid/lightbox. */
export function galleryItemToMemory(item: GalleryItem): GuestUpload {
  return {
    id: `gallery-${item.id}`,
    guestName: GALLERY_ATTRIBUTION,
    caption: item.caption,
    fileName: item.title,
    fileUrl: item.mediaUrl,
    mediaType: item.mediaType,
    eventId: item.eventId,
    status: 'approved',
    createdAt: item.createdAt ?? new Date(0).toISOString(),
    width: item.width,
    height: item.height,
    blurhash: item.blurhash,
  };
}

/** Never render an empty name — a guest who left it blank still gets attributed. */
export function guestNameOrFallback(guestName: string | undefined | null): string {
  const trimmed = (guestName ?? '').trim();
  return trimmed || 'A guest';
}

/** Placeholder/junk-free caption: missing, whitespace, or under 3 characters renders nothing. */
export function captionOrNull(caption: string | undefined | null): string | null {
  const trimmed = (caption ?? '').trim();
  return trimmed.length >= 3 ? trimmed : null;
}

/**
 * Real aspect ratio when known, as a CSS `<ratio>` string (e.g. "1920 / 1080")
 * — deliberately a string, not a number: React has no unitless-number
 * allowance for `aspectRatio`, so a bare number would get "px" appended and
 * silently break every tile's layout. Falls back to 4:3 and logs why.
 */
export function aspectRatioOf(memory: Pick<GuestUpload, 'id' | 'width' | 'height'>): string {
  if (memory.width && memory.height) return `${memory.width} / ${memory.height}`;
  console.warn(`Memory ${memory.id} has no width/height — falling back to 4:3.`);
  return '4 / 3';
}

/** Alt text: the caption if present, otherwise attributed to the guest. */
export function altTextFor(memory: Pick<GuestUpload, 'caption' | 'guestName'>): string {
  return captionOrNull(memory.caption) ?? `Photo shared by ${guestNameOrFallback(memory.guestName)}`;
}

/** First-letter initials for the attribution avatar (1-2 characters). */
export function initialsOf(guestName: string | undefined | null): string {
  const name = guestNameOrFallback(guestName);
  const parts = name.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'A';
}

/** First name only, for the attribution scrim. */
export function firstNameOf(guestName: string | undefined | null): string {
  return guestNameOrFallback(guestName).split(/\s+/)[0] ?? 'A guest';
}
