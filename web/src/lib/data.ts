import type { FamilyMember, GalleryItem, GuestUpload, PaymentMethod, StoryUpload, WeddingEvent, WeddingOverview } from './types';
import { API_URL, tenantHeaders } from './config';

// Read-only data fetching for the public website (Next.js server components).
// All wedding content comes from the live API â€” no dummy/placeholder data.
// When the API has no content yet, sections simply render empty.

/** Empty overview used only so the page can render before any details exist. */
const EMPTY_OVERVIEW: WeddingOverview = {
  brideName: '', groomName: '', weddingDate: '', venueName: '', venueAddress: '', transportDescription: '',
  mapUrl: '', streamUrl: '', giftUrl: '', themeName: '',
};

const CONTENT_CACHE_SECONDS = 60;
const MEMORIES_CACHE_SECONDS = 5;

async function fetchJson<T>(path: string, fallback: T, revalidateSeconds = CONTENT_CACHE_SECONDS, tenant?: string): Promise<T> {
  try {
    const res = await fetch(`${API_URL}${path}`, { headers: tenantHeaders(tenant), next: { revalidate: revalidateSeconds } });
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

/** Appends the language query so the API returns translated content. */
function q(path: string, lang?: string): string {
  return lang && lang !== 'en' ? `${path}?lang=${encodeURIComponent(lang)}` : path;
}

export async function getOverview(lang?: string, tenant?: string): Promise<WeddingOverview> {
  const data = await fetchJson<WeddingOverview | null>(q('/wedding', lang), null, CONTENT_CACHE_SECONDS, tenant);
  return data ?? EMPTY_OVERVIEW;
}

/** `failed` distinguishes "the API could not be reached" from "there are no
 *  events yet". They are not the same thing to an upload form: an empty list
 *  means nothing to tag, a failure means the guest must not be allowed to
 *  submit untaggable files. `fetchJson` swallows the difference, so ask for
 *  null on failure — a successful empty response is still an array. */
export type EventsResult = { events: WeddingEvent[]; failed: boolean };

export async function getEventsResult(lang?: string, tenant?: string): Promise<EventsResult> {
  const events = await fetchJson<WeddingEvent[] | null>(q('/wedding/events', lang), null, CONTENT_CACHE_SECONDS, tenant);
  return events ? { events, failed: false } : { events: [], failed: true };
}

/** Read-only callers that only render events (itinerary, gallery) and treat a
 *  failure as "nothing to show". Anything that writes must use
 *  `getEventsResult` and handle `failed` explicitly. */
export async function getEvents(lang?: string, tenant?: string): Promise<WeddingEvent[]> {
  return (await getEventsResult(lang, tenant)).events;
}

export function getFamily(lang?: string, tenant?: string): Promise<FamilyMember[]> {
  return fetchJson<FamilyMember[]>(q('/wedding/family', lang), [], CONTENT_CACHE_SECONDS, tenant);
}

export function getGallery(lang?: string, eventId?: string, tenant?: string): Promise<GalleryItem[]> {
  const path = q('/wedding/gallery', lang);
  const withEvent = eventId ? `${path}${path.includes('?') ? '&' : '?'}eventId=${encodeURIComponent(eventId)}` : path;
  return fetchJson<GalleryItem[]>(withEvent, [], CONTENT_CACHE_SECONDS, tenant);
}

export function getPaymentMethods(lang?: string, tenant?: string): Promise<PaymentMethod[]> {
  return fetchJson<PaymentMethod[]>(q('/wedding/payment-methods', lang), [], CONTENT_CACHE_SECONDS, tenant);
}

// Not localized (guest-submitted content), so this doesn't go through `q()`.
// `options` defaults to the historical unbounded newest-first behavior (used by
// the by-event swipe gallery) — the memories album page opts into paginated,
// oldest-first fetches explicitly.
export function getApprovedUploads(
  eventId?: string,
  options?: { limit?: number; offset?: number; order?: 'asc' | 'desc'; lang?: string },
  tenant?: string,
): Promise<GuestUpload[]> {
  const params = new URLSearchParams();
  if (eventId) params.set('eventId', eventId);
  if (options?.limit !== undefined) params.set('limit', String(options.limit));
  if (options?.offset !== undefined) params.set('offset', String(options.offset));
  if (options?.order) params.set('order', options.order);
  // English is the source, so it is never sent — the API short-circuits on it
  // and an absent parameter keeps these URLs cacheable.
  if (options?.lang && options.lang !== 'en') params.set('lang', options.lang);
  const query = params.toString();
  return fetchJson<GuestUpload[]>(`/uploads/approved${query ? `?${query}` : ''}`, [], MEMORIES_CACHE_SECONDS, tenant);
}

/** Explicit Stories plus every approved video, newest first. Omitting options
 * keeps the historical unbounded response for callers that still need it. */
export function getApprovedStories(
  options?: { limit?: number; offset?: number; lang?: string },
  tenant?: string,
): Promise<StoryUpload[]> {
  const params = new URLSearchParams();
  if (options?.limit !== undefined) params.set('limit', String(options.limit));
  if (options?.offset !== undefined) params.set('offset', String(options.offset));
  if (options?.lang && options.lang !== 'en') params.set('lang', options.lang);
  const query = params.toString();
  return fetchJson<StoryUpload[]>(`/uploads/stories${query ? `?${query}` : ''}`, [], MEMORIES_CACHE_SECONDS, tenant);
}

/** Totals for one workspace's memories album hero. */
export function getMemoriesSummary(tenant?: string): Promise<{ totalMemories: number; totalGuests: number }> {
  return fetchJson('/uploads/approved/summary', { totalMemories: 0, totalGuests: 0 }, MEMORIES_CACHE_SECONDS, tenant);
}


