import type { FamilyMember, GalleryItem, WeddingEvent, WeddingOverview } from './types';
import { API_URL } from './config';

// Read-only data fetching for the public website (Next.js server components).
// All wedding content comes from the live API — no dummy/placeholder data.
// When the API has no content yet, sections simply render empty.

/** Empty overview used only so the page can render before any details exist. */
const EMPTY_OVERVIEW: WeddingOverview = {
  brideName: '', groomName: '', weddingDate: '', venueName: '', venueAddress: '',
  mapUrl: '', streamUrl: '', giftUrl: '', themeName: '',
};

async function fetchJson<T>(path: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(`${API_URL}${path}`, { next: { revalidate: 10 } }); // refresh every 10s
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

export async function getOverview(): Promise<WeddingOverview> {
  const data = await fetchJson<WeddingOverview | null>('/wedding', null);
  return data ?? EMPTY_OVERVIEW;
}

export function getEvents(): Promise<WeddingEvent[]> {
  return fetchJson<WeddingEvent[]>('/wedding/events', []);
}

export function getFamily(): Promise<FamilyMember[]> {
  return fetchJson<FamilyMember[]>('/wedding/family', []);
}

export function getGallery(): Promise<GalleryItem[]> {
  return fetchJson<GalleryItem[]>('/wedding/gallery', []);
}
