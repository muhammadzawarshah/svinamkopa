/**
 * Post grouping, as pure functions over rows. No Nest, no database — so the
 * live feed (PostGroupingService) and the dry-run script both run *this* code
 * rather than two copies of the same rules. Two copies of the upload flow is
 * what put 156 rows in the wrong state; the same mistake here would put the
 * feed and the migration preview permanently out of step.
 *
 * The rules, in one place:
 *  - new rows with postId are grouped by that explicit submission id;
 *  - the rolling window and hard cap below apply only to legacy rows without it;
 *  1. rolling window — a row joins the current post if it is within the window
 *     of the PREVIOUS row, not the first, so a slow sequential upload stays one
 *     post;
 *  2. hard cap — no post spans more than `capMs`; a chain still running at the
 *     cap starts a new post;
 *  3. display name — a variant that is neither all-lowercase nor all-uppercase,
 *     most frequent one winning; otherwise the normalized name title-cased;
 *  4. rejected rows never join a post;
 *  5. reactions are keyed by device, never by guest (see PostGroupingService);
 *  6. an eventId matching no event is remapped to null; a blank guest name
 *     becomes the guest "A guest".
 */

export const DEFAULT_WINDOW_MS = 10 * 60 * 1000;
export const CAP_MS = 2 * 60 * 60 * 1000;
export const BLANK_NAME_NORMALIZED = 'a guest';
export const BLANK_NAME_DISPLAY = 'A guest';

/** How many distinct avatar colours the frontend cycles through. */
export const AVATAR_COLOR_COUNT = 6;

export type GroupableRow = {
  id: string;
  guestName: string;
  /** Entities model "no value" as undefined, raw SQL rows as null. Both. */
  caption?: string | null;
  postId?: string | null;
  eventId?: string | null;
  status: string;
  createdAt: Date | string;
};

export type GroupedPost<T extends GroupableRow = GroupableRow> = {
  /** Deterministic: the id of the post's first memory, so it survives across
   *  requests and can be put in a URL. */
  id: string;
  normalizedName: string;
  displayName: string;
  colorSeed: number;
  eventId: string | null;
  caption: string | null;
  createdAt: Date;
  status: 'approved' | 'pending';
  rows: T[];
  /** This post exists because the previous one hit the cap. */
  fromCap: boolean;
};

export type GroupingOptions = {
  windowMs?: number;
  capMs?: number;
  /** Event ids that actually exist; anything else is remapped to null. */
  knownEventIds?: ReadonlySet<string>;
};

export type GroupingResult<T extends GroupableRow = GroupableRow> = {
  posts: GroupedPost<T>[];
  /** Rejected rows, which never join a post. */
  rejected: T[];
  /** Rows whose eventId matched no event and were placed as untagged. */
  remapped: T[];
  /** Rows with a blank guest name, placed under "A guest". */
  blankNamed: T[];
};

/** Trim, collapse internal whitespace. Case preserved. */
export function tidy(raw: string | null | undefined): string {
  return (raw ?? '').trim().replace(/\s+/g, ' ');
}

/** The comparison key. A blank name is a guest too. */
export function normalizeName(raw: string | null | undefined): string {
  return tidy(raw).toLowerCase() || BLANK_NAME_NORMALIZED;
}

/** Neither all-lowercase nor all-uppercase — i.e. someone typed it like a name. */
export function looksTyped(spelling: string): boolean {
  return spelling !== spelling.toLowerCase() && spelling !== spelling.toUpperCase();
}

export function titleCase(normalized: string): string {
  return normalized.replace(/(^|\s)(\S)/g, (_match, lead: string, char: string) => lead + char.toUpperCase());
}

/**
 * Most frequent usably-cased spelling; ties broken by first appearance so the
 * result is stable across runs. If no variant is usably cased, the normalized
 * name title-cased — "evija" displays as "Evija".
 */
export function displayNameFor(spellings: Map<string, number>, firstSeen: Map<string, number>, normalized: string): string {
  const byFrequency = [...spellings.entries()].sort(
    (a, b) => b[1] - a[1] || (firstSeen.get(a[0]) ?? 0) - (firstSeen.get(b[0]) ?? 0),
  );
  const typed = byFrequency.filter(([spelling]) => looksTyped(spelling));
  return typed.length ? typed[0][0] : titleCase(normalized);
}

/** Stable per-name avatar colour: same person, same colour, every render. */
export function colorSeedFor(normalized: string): number {
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return hash % AVATAR_COLOR_COUNT;
}

function timeOf(value: Date | string): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

/**
 * Groups rows into posts. Input order does not matter; rows are sorted here.
 * Nothing is mutated.
 */
export function groupUploads<T extends GroupableRow>(rows: readonly T[], options: GroupingOptions = {}): GroupingResult<T> {
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
  const capMs = options.capMs ?? CAP_MS;
  const knownEventIds = options.knownEventIds;

  const rejected: T[] = [];
  const remapped: T[] = [];
  const blankNamed: T[] = [];
  const placed: { row: T; normalized: string; eventId: string | null }[] = [];

  for (const row of rows) {
    if (row.status === 'rejected') {
      rejected.push(row);
      continue;
    }
    if (!row.createdAt) continue;
    const normalized = normalizeName(row.guestName);
    if (!tidy(row.guestName)) blankNamed.push(row);
    // A tag pointing at no event becomes untagged rather than blocking the row.
    const orphan = Boolean(row.eventId && knownEventIds && !knownEventIds.has(row.eventId));
    if (orphan) remapped.push(row);
    placed.push({ row, normalized, eventId: orphan ? null : (row.eventId ?? null) });
  }

  // Display names are decided over every placed row, so one guest reads the
  // same in every post they appear in. Built in chronological order rather
  // than in whatever order the caller passed rows, so "first seen" — which
  // breaks ties between equally common spellings — never depends on whether
  // the query said ASC or DESC.
  const spellings = new Map<string, Map<string, number>>();
  const firstSeen = new Map<string, Map<string, number>>();
  const chronological = [...placed].sort((a, b) => timeOf(a.row.createdAt) - timeOf(b.row.createdAt));
  chronological.forEach((entry, index) => {
    const spelling = tidy(entry.row.guestName) || BLANK_NAME_DISPLAY;
    if (!spellings.has(entry.normalized)) {
      spellings.set(entry.normalized, new Map());
      firstSeen.set(entry.normalized, new Map());
    }
    const counts = spellings.get(entry.normalized)!;
    counts.set(spelling, (counts.get(spelling) ?? 0) + 1);
    const seen = firstSeen.get(entry.normalized)!;
    if (!seen.has(spelling)) seen.set(spelling, index);
  });

  const sorted = [...placed].sort((a, b) => {
    const nameCmp = a.normalized.localeCompare(b.normalized);
    if (nameCmp !== 0) return nameCmp;
    const eventCmp = String(a.eventId ?? ' null').localeCompare(String(b.eventId ?? ' null'));
    if (eventCmp !== 0) return eventCmp;
    // Explicit submissions are grouped together. Null ids share one legacy
    // bucket and remain chronological for the rolling-window fallback.
    const postCmp = String(a.row.postId ?? ' legacy').localeCompare(String(b.row.postId ?? ' legacy'));
    if (postCmp !== 0) return postCmp;
    return timeOf(a.row.createdAt) - timeOf(b.row.createdAt);
  });

  const posts: GroupedPost<T>[] = [];
  let current: GroupedPost<T> | null = null;
  let currentKey = '';
  let previousAt = 0;
  for (const entry of sorted) {
    const explicitPost = Boolean(entry.row.postId);
    const postKey = explicitPost ? `post:${entry.row.postId}` : 'legacy';
    const key = `${entry.normalized}|${entry.eventId ?? 'null'}|${postKey}`;
    const at = timeOf(entry.row.createdAt);
    const sameChain: boolean = current !== null && currentKey === key;
    const withinWindow: boolean = sameChain && (explicitPost || at - previousAt <= windowMs);
    const withinCap: boolean = sameChain && (explicitPost || at - current!.createdAt.getTime() <= capMs);
    const hitCap: boolean = withinWindow && !withinCap;
    if (!withinWindow || !withinCap) {
      current = {
        id: entry.row.id,
        normalizedName: entry.normalized,
        displayName: displayNameFor(spellings.get(entry.normalized)!, firstSeen.get(entry.normalized)!, entry.normalized),
        colorSeed: colorSeedFor(entry.normalized),
        eventId: entry.eventId,
        caption: null,
        createdAt: new Date(at),
        status: 'pending',
        rows: [],
        fromCap: hitCap,
      };
      currentKey = key;
      posts.push(current);
    }
    current!.rows.push(entry.row);
    // First non-empty caption in the group, by time. The per-photo captions on
    // guest_uploads are never touched.
    if (!current!.caption && tidy(entry.row.caption)) current!.caption = tidy(entry.row.caption);
    if (entry.row.status === 'approved') current!.status = 'approved';
    previousAt = at;
  }

  return { posts, rejected, remapped, blankNamed };
}
