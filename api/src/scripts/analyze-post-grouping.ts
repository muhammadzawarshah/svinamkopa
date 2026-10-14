import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import {
  BLANK_NAME_DISPLAY,
  BLANK_NAME_NORMALIZED,
  CAP_MS,
  DEFAULT_WINDOW_MS,
  displayNameFor as pickDisplayName,
  groupUploads,
  looksTyped,
  normalizeName,
  tidy,
  type GroupableRow,
} from '../modules/uploads/post-grouping';

/**
 * DRY RUN for post grouping (build-order step 4). READ-ONLY: every statement
 * below is a SELECT. This script writes nothing to any table — it prints what
 * the grouping would do so the result can be reviewed before any data moves.
 *
 * Run after `npm run build`:
 *   node dist/scripts/analyze-post-grouping.js
 *   node dist/scripts/analyze-post-grouping.js --window=4m --fixtures-only
 *   node dist/scripts/analyze-post-grouping.js --window=90s
 *
 * `--window` accepts s / m / h suffixes and defaults to 10 minutes. It is a
 * knob on purpose: the right value comes from measure-upload-gaps.js, not from
 * a guess, and this script is meant to be re-run at several values.
 *
 * Grouping rules:
 *  - normalized guest name = trimmed, internal whitespace collapsed, compared
 *    case-insensitively. Blank names become the guest "A guest".
 *  - displayName = a variant that is neither all-lowercase nor all-uppercase,
 *    most frequent one winning; if no variant qualifies, the normalized name
 *    title-cased.
 *  - a post = same guest + same eventId (null is its own value) + each row
 *    within the ROLLING window of the PREVIOUS row, and no post spanning more
 *    than the 2-hour cap. A chain hitting the cap starts a new post.
 *  - rejected rows never join a post; their postId would stay null.
 *  - post status = approved if any member is approved, otherwise pending.
 *  - post caption = first non-empty caption in the group, by time. The
 *    per-photo captions on guest_uploads are never touched.
 *  - an eventId matching no event row is remapped to null and the row placed.
 *  - guests created by the migration would get deviceToken = null: they are
 *    historical identities and cannot act as that guest.
 */

const BIG_POST = 20;
const LONG_SPAN_MS = 30 * 60 * 1000;
const FIXTURE_PREFIX = 'fixture-grouping-';

type UploadRow = GroupableRow & {
  id: string;
  guestName: string;
  caption: string | null;
  fileName: string;
  eventId: string | null;
  status: string;
  createdAt: Date;
};

type ReactionRow = { uploadId: string; emoji: string; reactorId: string };

type Placed = { row: UploadRow; normalized: string; eventId: string | null; remapped: boolean };

type Group = {
  key: string;
  normalizedName: string;
  displayName: string;
  eventId: string | null;
  rows: UploadRow[];
  caption: string | null;
  startedAt: Date;
  endedAt: Date;
  /** True when this group exists because the previous one hit the 2-hour cap. */
  fromCap: boolean;
  status: 'approved' | 'pending';
};

/** A heart in any of its encodings (with or without the variation selector). */
function isHeart(emoji: string): boolean {
  return emoji.startsWith('❤');
}

function pad(value: string | number, width: number): string {
  const text = String(value);
  return text.length >= width ? text : text + ' '.repeat(width - text.length);
}

function minutes(ms: number): string {
  return ms >= 3600_000 ? `${(ms / 3600_000).toFixed(1)}h` : `${(ms / 60000).toFixed(1)}m`;
}

function shortId(id: string): string {
  return id.slice(0, 8);
}

/** `--window=90s`, `--window=4m`, `--window=1.5h`; bare numbers are minutes. */
function parseWindow(argv: string[]): number {
  const arg = argv.find((a) => a.startsWith('--window='));
  if (!arg) return DEFAULT_WINDOW_MS;
  const raw = arg.slice('--window='.length).trim();
  const match = /^([0-9]*\.?[0-9]+)\s*(s|m|h)?$/i.exec(raw);
  if (!match) {
    console.error(`Could not read --window=${raw}. Use e.g. --window=90s, --window=4m, --window=1.5h.`);
    process.exit(1);
  }
  const value = Number(match[1]);
  const unit = (match[2] ?? 'm').toLowerCase();
  return value * (unit === 's' ? 1000 : unit === 'h' ? 3600_000 : 60_000);
}

async function run() {
  const fixturesOnly = process.argv.includes('--fixtures-only');
  const windowMs = parseWindow(process.argv);
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  const ds = app.get(DataSource);

  const uploads: UploadRow[] = await ds.query(
    'SELECT id, "guestName", caption, "fileName", "eventId", status::text AS status, "createdAt" ' +
      'FROM guest_uploads ' +
      (fixturesOnly ? 'WHERE "fileName" LIKE $1 ' : '') +
      'ORDER BY "createdAt" ASC',
    fixturesOnly ? [`${FIXTURE_PREFIX}%`] : [],
  );

  const eventRows: { id: string; title: string }[] = await ds.query('SELECT id, title FROM events');
  const eventTitles = new Map(eventRows.map((e) => [e.id, e.title]));

  const uploadIds = new Set(uploads.map((u) => u.id));
  const allReactions: ReactionRow[] = await ds.query('SELECT "uploadId", emoji, "reactorId" FROM memory_reactions');
  const reactions = allReactions.filter((r) => uploadIds.has(r.uploadId));

  console.log('='.repeat(78));
  console.log('POST GROUPING — DRY RUN. Nothing is written. No table is modified.');
  console.log('='.repeat(78));
  console.log(`corpus            : ${fixturesOnly ? `fixtures only ("${FIXTURE_PREFIX}*")` : 'every guest_uploads row'}`);
  console.log(`upload rows       : ${uploads.length}`);
  console.log(`reaction rows     : ${reactions.length}${fixturesOnly ? ` (of ${allReactions.length} in table)` : ''}`);
  console.log(`events on file    : ${eventRows.length}`);
  console.log(`rolling window    : ${minutes(windowMs)} from the PREVIOUS row  (--window=)`);
  console.log(`hard cap          : ${minutes(CAP_MS)} total span per post`);

  // ------------------------------------------------------- placement decisions
  // The rules themselves live in modules/uploads/post-grouping.ts, which is
  // also what the live feed runs. This script only reports on the result.
  const grouped = groupUploads<UploadRow>(uploads, {
    windowMs,
    capMs: CAP_MS,
    knownEventIds: new Set(eventTitles.keys()),
  });
  const rejected = grouped.rejected;
  const remaps = grouped.remapped;
  const blankNamed = grouped.blankNamed;
  const unplaceable = uploads
    .filter((row) => row.status !== 'rejected' && !row.createdAt)
    .map((row) => ({ row, reason: 'createdAt is null — cannot be placed in a time window' }));
  // Chronological, matching the order the grouper decides display names in.
  const postOfRow = new Map(grouped.posts.flatMap((post) => post.rows.map((row) => [row.id, post] as const)));
  const placed: Placed[] = uploads
    .filter((row) => postOfRow.has(row.id))
    .map((row) => ({
      row,
      normalized: postOfRow.get(row.id)!.normalizedName,
      eventId: postOfRow.get(row.id)!.eventId,
      remapped: remaps.includes(row),
    }));

  // ------------------------------------------------------------------- identities
  type Identity = { normalized: string; spellings: Map<string, number>; firstSeen: Map<string, number>; rows: number };
  const identities = new Map<string, Identity>();
  placed.forEach((entry, index) => {
    const spelling = tidy(entry.row.guestName) || BLANK_NAME_DISPLAY;
    let identity = identities.get(entry.normalized);
    if (!identity) {
      identity = { normalized: entry.normalized, spellings: new Map(), firstSeen: new Map(), rows: 0 };
      identities.set(entry.normalized, identity);
    }
    identity.rows += 1;
    identity.spellings.set(spelling, (identity.spellings.get(spelling) ?? 0) + 1);
    if (!identity.firstSeen.has(spelling)) identity.firstSeen.set(spelling, index);
  });

  function displayNameFor(identity: Identity): string {
    return pickDisplayName(identity.spellings, identity.firstSeen, identity.normalized);
  }

  console.log('\n' + '-'.repeat(78));
  console.log('1. GUEST IDENTITIES — one row per proposed guest');
  console.log('-'.repeat(78));
  console.log(`${pad('displayName', 22)}${pad('normalizedName', 22)}${pad('rows', 6)}spellings seen`);
  const sortedIdentities = [...identities.values()].sort((a, b) => b.rows - a.rows || a.normalized.localeCompare(b.normalized));
  for (const identity of sortedIdentities) {
    const spellings = [...identity.spellings.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([spelling, count]) => `"${spelling}" x${count}`)
      .join(', ');
    console.log(`${pad(displayNameFor(identity), 22)}${pad(identity.normalized, 22)}${pad(identity.rows, 6)}${spellings}`);
  }
  const merged = sortedIdentities.filter((i) => i.spellings.size > 1);
  const derived = sortedIdentities.filter((i) => ![...i.spellings.keys()].some(looksTyped));
  console.log(`\n${identities.size} guests proposed. ${merged.length} of them merge more than one spelling:`);
  for (const identity of merged) {
    console.log(`  - "${displayNameFor(identity)}" absorbs ${[...identity.spellings.keys()].map((s) => `"${s}"`).join(' + ')}`);
  }
  if (merged.length) console.log('  Check these by eye: this is the step that decides two spellings are one person.');
  if (derived.length) {
    console.log(`\n${derived.length} display name(s) had no usably-cased variant and were title-cased:`);
    for (const identity of derived) console.log(`  - "${identity.normalized}" -> "${displayNameFor(identity)}"`);
  }

  // ---------------------------------------------------------------------- groups
  const groups: Group[] = grouped.posts.map((post) => ({
    key: `${post.normalizedName}|${post.eventId ?? 'null'}`,
    normalizedName: post.normalizedName,
    displayName: post.displayName,
    eventId: post.eventId,
    rows: post.rows,
    caption: post.caption,
    startedAt: new Date(post.rows[0].createdAt),
    endedAt: new Date(post.rows[post.rows.length - 1].createdAt),
    fromCap: post.fromCap,
    status: post.status,
  }));
  const capSplits = groups.filter((group) => group.fromCap).length;

  /** Decided by the shared grouper: approved if any member is approved. */
  function statusOf(group: Group): string {
    return group.status;
  }

  console.log('\n' + '-'.repeat(78));
  console.log('2. PROPOSED POSTS');
  console.log('-'.repeat(78));
  console.log(`${placed.length} placeable rows would become ${groups.length} posts.`);
  console.log(`(${rejected.length} rejected row${rejected.length === 1 ? '' : 's'} excluded — see section 5.)`);
  const histogram = new Map<number, number>();
  for (const group of groups) histogram.set(group.rows.length, (histogram.get(group.rows.length) ?? 0) + 1);
  console.log('\nphotos per post:');
  for (const size of [...histogram.keys()].sort((a, b) => a - b)) {
    const count = histogram.get(size)!;
    console.log(`  ${pad(`${size} photo${size === 1 ? '' : 's'}`, 12)}${pad(count, 5)}post${count === 1 ? '' : 's'}  ${'#'.repeat(Math.min(count, 40))}`);
  }
  const singles = groups.filter((g) => g.rows.length === 1).length;
  console.log(`\nlargest post: ${Math.max(...groups.map((g) => g.rows.length))} photos`);
  console.log(`single-photo posts: ${singles} of ${groups.length}`);

  console.log('\nevery proposed post:');
  console.log(`${pad('#', 4)}${pad('guest', 16)}${pad('event', 18)}${pad('photos', 8)}${pad('span', 8)}${pad('status', 10)}caption`);
  groups.forEach((group, index) => {
    const span = new Date(group.endedAt).getTime() - new Date(group.startedAt).getTime();
    const event = group.eventId ? (eventTitles.get(group.eventId) ?? shortId(group.eventId)) : '(no event)';
    const caption = group.caption ? `"${group.caption.slice(0, 30)}"` : '(none)';
    const capMark = group.fromCap ? ' [cap]' : '';
    console.log(
      `${pad(index + 1, 4)}${pad(group.displayName, 16)}${pad(event, 18)}${pad(group.rows.length, 8)}${pad(minutes(span), 8)}${pad(statusOf(group), 10)}${caption}${capMark}`,
    );
  });

  // -------------------------------------------------------------------- suspects
  console.log('\n' + '-'.repeat(78));
  console.log('3. GROUPS MOST LIKELY TO BE WRONG');
  console.log('-'.repeat(78));
  const big = groups.filter((g) => g.rows.length > BIG_POST);
  const long = groups.filter((g) => new Date(g.endedAt).getTime() - new Date(g.startedAt).getTime() > LONG_SPAN_MS);
  console.log(`groups with more than ${BIG_POST} photos: ${big.length}`);
  for (const group of big) {
    const span = new Date(group.endedAt).getTime() - new Date(group.startedAt).getTime();
    console.log(`  - ${group.displayName}, ${group.rows.length} photos in ${minutes(span)}, event ${group.eventId ? (eventTitles.get(group.eventId) ?? shortId(group.eventId)) : '(none)'}`);
    console.log(`    first: ${new Date(group.startedAt).toISOString()}  last: ${new Date(group.endedAt).toISOString()}`);
  }
  console.log(`groups spanning more than ${LONG_SPAN_MS / 60000} minutes: ${long.length}`);
  for (const group of long) {
    const span = new Date(group.endedAt).getTime() - new Date(group.startedAt).getTime();
    console.log(`  - ${group.displayName}, ${group.rows.length} photos over ${minutes(span)}, event ${group.eventId ? (eventTitles.get(group.eventId) ?? shortId(group.eventId)) : '(none)'}`);
    console.log(`    first: ${new Date(group.startedAt).toISOString()}  last: ${new Date(group.endedAt).toISOString()}`);
  }
  console.log(`posts created by hitting the ${minutes(CAP_MS)} cap: ${capSplits}`);
  for (const group of groups.filter((g) => g.fromCap)) {
    console.log(`  - ${group.displayName}: a chain was still running at the cap and was cut here (${new Date(group.startedAt).toISOString()})`);
  }
  if (capSplits) console.log('  These boundaries are arbitrary by construction — the cap chose them, not the data.');

  // ------------------------------------------------------------------- reactions
  console.log('\n' + '-'.repeat(78));
  console.log('4. REACTION COLLAPSE PREVIEW (per device)');
  console.log('-'.repeat(78));
  const postOfUpload = new Map<string, number>();
  groups.forEach((group, index) => group.rows.forEach((row) => postOfUpload.set(row.id, index)));
  const byEmoji = new Map<string, number>();
  for (const reaction of reactions) byEmoji.set(reaction.emoji, (byEmoji.get(reaction.emoji) ?? 0) + 1);
  const hearts = reactions.filter((r) => isHeart(r.emoji));
  const others = reactions.filter((r) => !isHeart(r.emoji));
  const orphanReactions = reactions.filter((r) => !postOfUpload.has(r.uploadId));
  const loves = new Set(
    hearts.filter((r) => postOfUpload.has(r.uploadId)).map((r) => `${r.reactorId}|${postOfUpload.get(r.uploadId)}`),
  );
  console.log(`memory_reactions rows in scope : ${reactions.length}`);
  console.log('emoji breakdown:');
  for (const [emoji, count] of [...byEmoji.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${emoji}  ${pad(count, 5)}${isHeart(emoji) ? 'becomes a Love' : 'DISCARDED — no equivalent in a Love-only model'}`);
  }
  console.log(`hearts                         : ${hearts.length}`);
  console.log(`distinct (device, post) Loves  : ${loves.size}`);
  console.log(`hearts absorbed by collapsing  : ${hearts.length - loves.size}`);
  console.log(`non-heart reactions discarded  : ${others.length}`);
  if (orphanReactions.length) {
    console.log(`reactions on rows in no post   : ${orphanReactions.length} (rejected rows — they belong to no post)`);
  }
  console.log('\n  Post reactions are keyed by device (reactorId / deviceToken), never by guest.');

  // ------------------------------------------- rows not placed, or placed with a change
  console.log('\n' + '-'.repeat(78));
  console.log('5. ROWS NOT IN A POST, AND ROWS PLACED WITH A CHANGE');
  console.log('-'.repeat(78));
  console.log(`rejected rows orphaned (postId stays null): ${rejected.length}`);
  for (const row of rejected) {
    console.log(`  - ${shortId(row.id)}  "${row.guestName}"  ${row.fileName}`);
  }
  console.log(`\norphan eventId remapped to null: ${remaps.length}`);
  for (const row of remaps) {
    console.log(`  - ${shortId(row.id)}  "${row.guestName}"  ${row.fileName}`);
    console.log(`    eventId ${row.eventId} matches no event row — placed as untagged`);
  }
  console.log(`\nblank guest names attributed to "${BLANK_NAME_DISPLAY}": ${blankNamed.length}`);
  for (const row of blankNamed) {
    console.log(`  - ${shortId(row.id)}  ${row.fileName}`);
  }
  console.log(`\nrows that could not be placed at all: ${unplaceable.length}`);
  for (const { row, reason } of unplaceable) {
    console.log(`  - ${shortId(row.id)}  "${row.guestName}"  ${row.fileName}: ${reason}`);
  }

  console.log('\n' + '='.repeat(78));
  console.log('END OF DRY RUN — nothing was written.');
  console.log('='.repeat(78));

  await app.close();
}

void run();
