import { API_URL, tenantHeaders } from './config';

/** The emoji guests can react with (must match the backend ALLOWED_REACTIONS). */
export const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '👏', '🎉', '🔥'];

/** Accessible names for each reaction emoji, for aria-labels. */
export const REACTION_NAMES: Record<string, string> = {
  '👍': 'like', '❤️': 'love', '😂': 'laugh', '😮': 'wow',
  '😢': 'sad', '👏': 'clap', '🎉': 'celebrate', '🔥': 'fire',
};

export type ReactionState = { counts: Record<string, number>; mine: string[] };

export const EMPTY_REACTIONS: ReactionState = { counts: {}, mine: [] };

/** A reactor has at most one active reaction per memory (server-enforced). */
export function myReactionOf(state: ReactionState): string | null {
  return state.mine[0] ?? null;
}

/** Sum of all reaction counts, for the tile's single heart+number display. */
export function totalReactionsOf(state: ReactionState): number {
  return Object.values(state.counts).reduce((sum, n) => sum + n, 0);
}

const REACTOR_KEY = 'wedding_reactor_id';

function newReactorId(): string {
  return crypto.randomUUID?.() ?? `r-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** A stable per-browser id so a device can toggle its own reactions (no login). */
export function getReactorId(): string {
  if (typeof window === 'undefined') return '';
  try {
    let id = localStorage.getItem(REACTOR_KEY);
    if (!id) {
      id = newReactorId();
      localStorage.setItem(REACTOR_KEY, id);
    }
    return id;
  } catch {
    const match = document.cookie.match(new RegExp(`(?:^|; )${REACTOR_KEY}=([^;]*)`));
    if (match?.[1]) return decodeURIComponent(match[1]);
    const id = newReactorId();
    document.cookie = `${REACTOR_KEY}=${encodeURIComponent(id)}; Max-Age=31536000; Path=/; SameSite=Lax`;
    return id;
  }
}

/** Batch reaction counts (+ this device's reactions) for many memories. */
export async function fetchReactions(ids: string[], reactor: string): Promise<Record<string, ReactionState>> {
  if (!ids.length) return {};
  try {
    const res = await fetch(
      `${API_URL}/uploads/reactions?ids=${ids.map(encodeURIComponent).join(',')}&reactor=${encodeURIComponent(reactor)}`,
      { headers: tenantHeaders(), cache: 'no-store' },
    );
    if (!res.ok) return {};
    return (await res.json()) as Record<string, ReactionState>;
  } catch {
    return {};
  }
}

/** Toggle this device's reaction; returns the memory's fresh counts. */
export async function toggleReaction(uploadId: string, emoji: string, reactorId: string): Promise<ReactionState | null> {
  try {
    const res = await fetch(`${API_URL}/uploads/${uploadId}/reactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...tenantHeaders() },
      body: JSON.stringify({ emoji, reactorId }),
    });
    if (!res.ok) return null;
    return (await res.json()) as ReactionState;
  } catch {
    return null;
  }
}
