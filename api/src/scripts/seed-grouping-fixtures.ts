import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';

/**
 * Local fixture data for testing the post-grouping dry run. The local database
 * has a handful of real rows; production has 160. Reasoning about the grouping
 * from 4 rows proves nothing, so this seeds a corpus that exercises every rule
 * and every warning the analysis can emit.
 *
 * Run after `npm run build`:
 *   node dist/scripts/seed-grouping-fixtures.js          # clean, then seed
 *   node dist/scripts/seed-grouping-fixtures.js --clean  # remove fixtures only
 *   node dist/scripts/seed-grouping-fixtures.js --with-approved
 *   node dist/scripts/seed-grouping-fixtures.js --feed-demo
 *
 * `--with-approved` adds one approved row so the "post is approved if any
 * member is approved" rule can be exercised. It is off by default because an
 * approved row is public, and a fixture row has no file behind it — it would
 * show up in the gallery as a broken image until cleaned.
 *
 * `--feed-demo` seeds four approved posts of 1, 2, 3 and 5 photos so the feed's
 * four collage layouts can all be seen locally. It reuses the file URLs and
 * real dimensions of photos already approved in this database, so the images
 * actually render. Also off by default, for the same reason: these rows are
 * public until cleaned.
 *
 * Safety:
 *  - refuses to run when NODE_ENV=production;
 *  - every row it creates has fileName starting `fixture-grouping-`, and it
 *    only ever deletes rows matching that prefix, so real uploads are never
 *    touched;
 *  - no fixture is `approved` unless --with-approved is passed, so by default
 *    none of it can appear on the public site;
 *  - idempotent: it removes its own previous fixtures before inserting.
 *
 * What it covers:
 *  - one guest under three spellings (case + surrounding whitespace);
 *  - one guest with a collapsible double space in the middle of the name;
 *  - multi-file batches, including one over the 20-photo warning threshold;
 *  - a slow 2h32m upload chain that only the 2-hour cap can break;
 *  - two batches by the same guest split by the 10-minute window;
 *  - untagged rows (eventId null) as their own grouping value;
 *  - names with no usably-cased variant (all-lowercase, all-uppercase), which
 *    must fall back to a title-cased display name;
 *  - a whitespace-only guest name and a row whose eventId matches no event,
 *    both of which the analysis has to repair rather than refuse;
 *  - reactions: repeat hearts by one device on one post, hearts by different
 *    devices, and non-heart emoji that a Love-only model would discard.
 */

const PREFIX = 'fixture-grouping-';
const MINUTE = 60 * 1000;

type NewRow = {
  guestName: string;
  caption: string;
  minutesFromBase: number;
  eventSlot: 0 | 1 | null | 'orphan';
  status: 'pending' | 'approved' | 'rejected';
  label: string;
};

/** Base time: a fixed point three days back, so runs are comparable. */
function baseTime(): Date {
  const now = new Date();
  now.setHours(11, 0, 0, 0);
  return new Date(now.getTime() - 3 * 24 * 60 * MINUTE);
}

function batch(
  guestName: string,
  count: number,
  startMinute: number,
  gapMinutes: number,
  eventSlot: NewRow['eventSlot'],
  label: string,
  captions: Record<number, string> = {},
  status: NewRow['status'] = 'pending',
): NewRow[] {
  return Array.from({ length: count }, (_, i) => ({
    guestName,
    caption: captions[i] ?? '',
    minutesFromBase: startMinute + i * gapMinutes,
    eventSlot,
    status,
    label: `${label}-${i + 1}`,
  }));
}

const ORPHAN_EVENT_ID = '00000000-0000-4000-8000-0000000000ff';

async function run() {
  if (process.env.NODE_ENV === 'production') {
    console.error('Refusing to seed fixtures with NODE_ENV=production.');
    process.exit(1);
  }

  const cleanOnly = process.argv.includes('--clean');
  const withApproved = process.argv.includes('--with-approved');
  const feedDemo = process.argv.includes('--feed-demo');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  const ds = app.get(DataSource);

  // Delete reactions on fixture uploads first, then the uploads themselves.
  const existing: { id: string }[] = await ds.query('SELECT id FROM guest_uploads WHERE "fileName" LIKE $1', [`${PREFIX}%`]);
  if (existing.length) {
    await ds.query('DELETE FROM memory_reactions WHERE "uploadId" = ANY($1::varchar[])', [existing.map((r) => r.id)]);
    await ds.query('DELETE FROM guest_uploads WHERE "fileName" LIKE $1', [`${PREFIX}%`]);
  }
  console.log(`removed ${existing.length} existing fixture upload row(s)`);
  if (cleanOnly) {
    const remaining: { count: string }[] = await ds.query('SELECT count(*) FROM guest_uploads');
    console.log(`guest_uploads now holds ${remaining[0].count} row(s) — real data untouched.`);
    await app.close();
    return;
  }

  const events: { id: string; title: string }[] = await ds.query('SELECT id, title FROM events ORDER BY "sortOrder" ASC, title ASC');
  if (events.length < 2) {
    console.error(`Need at least 2 events to seed representative fixtures; found ${events.length}.`);
    await app.close();
    process.exit(1);
  }
  const eventIds = [events[0].id, events[1].id];
  console.log(`using events: "${events[0].title}" and "${events[1].title}"`);

  const rows: NewRow[] = [
    // One guest, three spellings, one batch — must merge into a single guest
    // and a single post.
    ...batch('Evija', 1, 0, 1, 0, 'evija-a', { 0: '' }),
    ...batch('evija', 1, 1, 1, 0, 'evija-b'),
    ...batch('  Evija  ', 1, 2, 1, 0, 'evija-c', { 0: 'The ceremony from our side of the aisle' }),
    ...batch('EVIJA', 1, 3, 1, 0, 'evija-d', { 0: 'second caption, must not win' }),
    // Same guest, different event, 45 minutes later — a separate post twice over.
    ...batch('evija', 2, 45, 2, 1, 'evija-later'),
    // Untagged batch, then one more row 15 minutes after it starts: outside the
    // 10-minute window, so it must become its own post.
    ...batch('Rihards', 3, 120, 1, null, 'rihards-a', { 1: 'Dancing' }),
    ...batch('Rihards', 1, 135, 1, null, 'rihards-b'),
    // Double space inside the name — collapses to one identity with the next.
    ...batch('Anna  Marija', 1, 200, 1, 0, 'anna-a'),
    ...batch('Anna Marija', 1, 205, 1, 0, 'anna-b', { 0: 'Us with the horses' }),
    // Over the 20-photo warning threshold, inside the window (20s apart).
    ...batch('Krišjānis', 24, 300, 1 / 3, 1, 'krisjanis'),
    // A slow phone upload: 20 rows, 8 minutes apart, 2h32m end to end. Under a
    // rolling window every gap is small enough to chain, so this is what the
    // 2-hour cap exists to break — and what a fixed window would have chopped
    // into arbitrary pieces.
    ...batch('Māra', 20, 600, 8, 0, 'mara'),
    // A rejected row inside an otherwise pending batch, so the report shows a
    // mixed-status post.
    ...batch('Rihards', 1, 121, 1, null, 'rihards-rejected', {}, 'rejected'),
    // No usably-cased variant: display name must be title-cased from the
    // normalized name ("pēteris" -> "Pēteris", "ANDRIS" -> "Andris").
    ...batch('pēteris', 2, 460, 1, 0, 'peteris'),
    ...batch('ANDRIS', 2, 470, 1, 1, 'andris'),
    // Placed under the guest "A guest": a blank name is still someone.
    ...batch('   ', 1, 400, 1, 0, 'blank-name'),
    // eventId references no event row: remapped to null, not refused.
    ...batch('Ilze', 1, 420, 1, 'orphan', 'orphan-event'),
    // Opt-in only: makes Rihards' first batch mixed pending+approved.
    ...(withApproved ? batch('Rihards', 1, 122, 1, null, 'rihards-approved', {}, 'approved') : []),
  ];

  const base = baseTime();
  const inserted: { id: string; label: string }[] = [];
  for (const row of rows) {
    const eventId =
      row.eventSlot === 'orphan' ? ORPHAN_EVENT_ID : row.eventSlot === null ? null : eventIds[row.eventSlot];
    const createdAt = new Date(base.getTime() + row.minutesFromBase * MINUTE);
    const result: { id: string }[] = await ds.query(
      'INSERT INTO guest_uploads ("guestName", caption, "fileName", "fileUrl", "mediaType", "fileSizeBytes", status, "eventId", "createdAt", "updatedAt") ' +
        'VALUES ($1, $2, $3, $4, $5, $6, $7::guest_uploads_status_enum, $8, $9, $9) RETURNING id',
      [
        row.guestName,
        row.caption,
        `${PREFIX}${row.label}.jpg`,
        `/uploads/${PREFIX}${row.label}.jpg`,
        'photo',
        1024,
        row.status,
        eventId,
        createdAt,
      ],
    );
    inserted.push({ id: result[0].id, label: row.label });
  }
  console.log(`inserted ${inserted.length} fixture upload row(s)`);

  const idOf = (label: string) => inserted.find((r) => r.label === label)!.id;

  // Reactions. The point of these is the collapse arithmetic:
  //   device-1 hearts three photos of Evija's first post  -> 1 Love
  //   device-2 hearts one photo of the same post          -> 1 Love
  //   device-2 hearts two photos of the big batch         -> 1 Love
  //   device-1 hearts one photo of Rihards' first post    -> 1 Love
  //   two non-heart reactions                             -> discarded
  const reactions: [string, string, string][] = [
    ['evija-a-1', '❤️', 'fixture-device-1'],
    ['evija-b-1', '❤️', 'fixture-device-1'],
    ['evija-c-1', '❤️', 'fixture-device-1'],
    ['evija-a-1', '❤️', 'fixture-device-2'],
    ['evija-d-1', '😂', 'fixture-device-1'],
    ['krisjanis-1', '❤️', 'fixture-device-2'],
    ['krisjanis-2', '❤️', 'fixture-device-2'],
    ['krisjanis-3', '👏', 'fixture-device-3'],
    ['rihards-a-1', '❤️', 'fixture-device-1'],
  ];
  for (const [label, emoji, reactorId] of reactions) {
    await ds.query(
      'INSERT INTO memory_reactions ("uploadId", emoji, "reactorId") VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
      [idOf(label), emoji, reactorId],
    );
  }
  console.log(`inserted ${reactions.length} fixture reaction row(s)`);

  if (feedDemo) {
    // Reuse real approved media so the collage has something to draw. Fixture
    // rows carry no file of their own.
    const media: { fileUrl: string; width: number | null; height: number | null; blurhash: string | null }[] =
      await ds.query(
        'SELECT "fileUrl", width, height, blurhash FROM guest_uploads ' +
          "WHERE status = 'approved' AND \"fileUrl\" IS NOT NULL AND \"fileName\" NOT LIKE $1",
        [`${PREFIX}%`],
      );
    if (!media.length) {
      console.log('--feed-demo skipped: no approved media in this database to borrow.');
    } else {
      const demoPosts: { guest: string; count: number; caption: string; slot: 0 | 1 | null }[] = [
        { guest: 'Zane', count: 1, caption: 'The first look.', slot: 0 },
        { guest: 'Toms', count: 2, caption: '', slot: 0 },
        { guest: 'Laura', count: 3, caption: 'Best table at the reception, no arguments.', slot: 1 },
        { guest: 'Jānis', count: 5, caption: '', slot: null },
      ];
      let demoRows = 0;
      for (let postIndex = 0; postIndex < demoPosts.length; postIndex += 1) {
        const post = demoPosts[postIndex];
        for (let i = 0; i < post.count; i += 1) {
          const source = media[(postIndex + i) % media.length];
          const createdAt = new Date(base.getTime() + (700 + postIndex * 90 + i) * MINUTE);
          await ds.query(
            'INSERT INTO guest_uploads ("guestName", caption, "fileName", "fileUrl", "mediaType", "fileSizeBytes", status, "eventId", width, height, blurhash, "createdAt", "updatedAt") ' +
              "VALUES ($1, $2, $3, $4, 'photo', 1024, 'approved'::guest_uploads_status_enum, $5, $6, $7, $8, $9, $9)",
            [
              post.guest,
              i === 0 ? post.caption : '',
              `${PREFIX}demo-${post.guest.toLowerCase()}-${i + 1}.jpg`,
              source.fileUrl,
              post.slot === null ? null : eventIds[post.slot],
              source.width,
              source.height,
              source.blurhash,
              createdAt,
            ],
          );
          demoRows += 1;
        }
      }
      console.log(`--feed-demo: inserted ${demoRows} approved row(s) as 4 posts (1, 2, 3 and 5 photos).`);
    }
  }

  const totals: { uploads: string; fixtures: string }[] = await ds.query(
    'SELECT (SELECT count(*) FROM guest_uploads) AS uploads, (SELECT count(*) FROM guest_uploads WHERE "fileName" LIKE $1) AS fixtures',
    [`${PREFIX}%`],
  );
  console.log(`guest_uploads now holds ${totals[0].uploads} row(s), of which ${totals[0].fixtures} are fixtures.`);
  if (withApproved) {
    console.log(
      'WARNING: --with-approved created 1 approved fixture row. It is public and has no file\n' +
        '         behind it. Re-run without the flag (or --clean) as soon as you are done.',
    );
  }
  if (feedDemo) {
    console.log(
      'WARNING: --feed-demo created approved rows. They are public on this site until you\n' +
        '         re-run without the flag (or --clean).',
    );
  }
  if (!withApproved && !feedDemo) {
    console.log('Nothing was approved, so none of this is visible on the site.');
  }
  console.log('Remove it again with: node dist/scripts/seed-grouping-fixtures.js --clean');

  await app.close();
}

void run();
