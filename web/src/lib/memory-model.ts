/*
 * Target data model for the memories redesign (brief section 3). These
 * describe the future Post-grouped shape, not the current `guest_uploads`
 * table — nothing in the app constructs these yet; that's later build-order
 * steps (4: post grouping, 10: comments, 12: admin). Kept in their own file
 * rather than merged into `types.ts` because `WeddingEvent` here has a
 * different shape (name/startTime/dayLabel/order) than the `WeddingEvent`
 * already used throughout the live app (title/eventDate/eventTime/sortOrder,
 * see `types.ts`) — reconciling the two is the section-15-step-4 migration,
 * not a rename to do quietly here.
 */

export type MemoryStatus = 'pending' | 'approved' | 'hidden';

export interface WeddingEvent {
  id: string;
  name: string; // "The I do moment"
  startTime: string; // "15:00"
  dayLabel: string; // "17 July 2026"
  place: string;
  description: string; // reuse the itinerary copy already on the site
  order: number; // drives "Event 2 of 9" and up-next
  coverMemoryId?: string; // admin-selected
  memoryCount: number; // from a cached COUNT, not from loaded rows
}

export interface Memory {
  id: string;
  postId: string;
  eventId: string | null;
  status: MemoryStatus;
  fileKey: string;
  width: number; // required
  height: number; // required
  blurhash?: string;
  takenAt?: string; // EXIF DateTimeOriginal, ISO
  uploadedAt: string;
  rotation: 0 | 90 | 180 | 270;
  featured: boolean;
  order: number; // admin drag-to-reorder within an event
  type: 'photo' | 'video';
  durationSec?: number;
}

export interface Post {
  id: string;
  guestId: string;
  eventId: string | null;
  caption?: string;
  createdAt: string;
  status: MemoryStatus;
  memoryIds: string[]; // 1..n — a post is what one guest sent in one go
  reactionCount: number;
  commentCount: number;
  myReaction?: boolean;
}

export interface Guest {
  id: string;
  displayName: string;
  deviceToken: string; // random uuid in localStorage, NOT an account
  colorSeed: number; // drives the avatar circle colour
  createdAt: string;
}

export interface Comment {
  id: string;
  postId: string;
  guestId: string;
  body: string; // max 600 chars
  createdAt: string;
  editedAt?: string;
  status: 'visible' | 'hidden';
}

/** Fixed six-colour array for avatar circles, indexed by `guest.colorSeed` —
 *  same person, same colour, every render. These six are part of the palette
 *  (build-order step 2) and are the one exception to "no hex outside
 *  tokens.css": they are indexed by an integer, which CSS cannot do. */
export const AVATAR_COLORS = [
  '#8A6812', '#9C5B34', '#5C6B4A', '#7E4F5E', '#4E6470', '#7A5C2E',
] as const;

export function avatarColorFor(colorSeed: number): string {
  return AVATAR_COLORS[colorSeed % AVATAR_COLORS.length];
}

/** `displayName` missing → "A guest". Never render an empty string. */
export function displayNameOrFallback(displayName: string | undefined | null): string {
  const trimmed = (displayName ?? '').trim();
  return trimmed || 'A guest';
}

/** `caption` missing, whitespace-only, or under 3 characters → render
 *  nothing. Never render the raw value (the old page printed placeholder
 *  junk like "fxvf" straight to screen). */
export function postCaptionOrNull(caption: string | undefined | null): string | null {
  const trimmed = (caption ?? '').trim();
  return trimmed.length >= 3 ? trimmed : null;
}

// `width`/`height` are intentionally NOT backfilled here. Per brief section 3,
// missing dimensions are backfilled server-side from `sharp` metadata at
// upload time (section 11) — the frontend must never guess an aspect ratio.
