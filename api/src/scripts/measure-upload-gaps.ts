import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';

/**
 * Measures where real upload batches actually end. READ-ONLY: every statement
 * is a SELECT, nothing is written to any table.
 *
 * For each normalized guest it prints the sorted createdAt series and the gap
 * in seconds between each consecutive pair, then a histogram of every gap in
 * the corpus. The grouping window belongs in the valley between the dense
 * cluster of within-batch gaps and the long tail of between-batch gaps — this
 * report is how that valley is found, rather than guessed.
 *
 * Gaps are per guest across all their rows, ignoring eventId: a guest tagging
 * different events inside one upload session is exactly the case the window
 * has to survive, so splitting by event first would hide it.
 *
 * Run after `npm run build`:
 *   node dist/scripts/measure-upload-gaps.js                 # every row
 *   node dist/scripts/measure-upload-gaps.js --fixtures-only # seeded rows
 *   node dist/scripts/measure-upload-gaps.js --no-series     # histogram only
 */

const FIXTURE_PREFIX = 'fixture-grouping-';

type UploadRow = { id: string; guestName: string; fileName: string; eventId: string | null; createdAt: Date };

const BUCKETS: { label: string; maxSeconds: number }[] = [
  { label: '0-10s', maxSeconds: 10 },
  { label: '10-30s', maxSeconds: 30 },
  { label: '30s-2m', maxSeconds: 120 },
  { label: '2-5m', maxSeconds: 300 },
  { label: '5-10m', maxSeconds: 600 },
  { label: '10-30m', maxSeconds: 1800 },
  { label: '30m-2h', maxSeconds: 7200 },
  { label: '2h-1d', maxSeconds: 86400 },
  { label: '>1d', maxSeconds: Number.POSITIVE_INFINITY },
];

function tidy(raw: string): string {
  return (raw ?? '').trim().replace(/\s+/g, ' ');
}

function normalizeName(raw: string): string {
  return tidy(raw).toLowerCase() || 'a guest';
}

function pad(value: string | number, width: number): string {
  const text = String(value);
  return text.length >= width ? text : text + ' '.repeat(width - text.length);
}

function padLeft(value: string | number, width: number): string {
  const text = String(value);
  return text.length >= width ? text : ' '.repeat(width - text.length) + text;
}

/** Seconds as something readable at a glance: 8s, 3m20s, 2h14m, 3d. */
function human(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m${seconds % 60 ? `${seconds % 60}s` : ''}`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h${Math.floor((seconds % 3600) / 60) ? `${Math.floor((seconds % 3600) / 60)}m` : ''}`;
  return `${(seconds / 86400).toFixed(1)}d`;
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

async function run() {
  const fixturesOnly = process.argv.includes('--fixtures-only');
  const noSeries = process.argv.includes('--no-series');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  const ds = app.get(DataSource);

  const uploads: UploadRow[] = await ds.query(
    'SELECT id, "guestName", "fileName", "eventId", "createdAt" FROM guest_uploads ' +
      (fixturesOnly ? 'WHERE "fileName" LIKE $1 ' : '') +
      'ORDER BY "createdAt" ASC',
    fixturesOnly ? [`${FIXTURE_PREFIX}%`] : [],
  );

  const byGuest = new Map<string, UploadRow[]>();
  for (const row of uploads) {
    const key = normalizeName(row.guestName);
    if (!byGuest.has(key)) byGuest.set(key, []);
    byGuest.get(key)!.push(row);
  }
  for (const rows of byGuest.values()) {
    rows.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }

  console.log('='.repeat(78));
  console.log('UPLOAD GAP MEASUREMENT — READ-ONLY. Nothing is written.');
  console.log('='.repeat(78));
  console.log(`corpus       : ${fixturesOnly ? `fixtures only ("${FIXTURE_PREFIX}*")` : 'every guest_uploads row'}`);
  console.log(`upload rows  : ${uploads.length}`);
  console.log(`guests       : ${byGuest.size}`);

  const allGaps: number[] = [];
  const guestKeys = [...byGuest.keys()].sort((a, b) => byGuest.get(b)!.length - byGuest.get(a)!.length || a.localeCompare(b));

  if (!noSeries) {
    console.log('\n' + '-'.repeat(78));
    console.log('PER-GUEST SERIES — createdAt, and the gap from the previous row');
    console.log('-'.repeat(78));
  }
  for (const key of guestKeys) {
    const rows = byGuest.get(key)!;
    if (!noSeries) {
      console.log(`\n${key}  (${rows.length} row${rows.length === 1 ? '' : 's'})`);
      console.log(`  ${pad('#', 5)}${pad('createdAt', 26)}${padLeft('gap', 12)}   file`);
    }
    rows.forEach((row, index) => {
      const at = new Date(row.createdAt);
      const gapSeconds =
        index === 0 ? null : Math.round((at.getTime() - new Date(rows[index - 1].createdAt).getTime()) / 1000);
      if (gapSeconds !== null) allGaps.push(gapSeconds);
      if (!noSeries) {
        const gapText = gapSeconds === null ? '—' : `${gapSeconds}s (${human(gapSeconds)})`;
        console.log(`  ${pad(index + 1, 5)}${pad(at.toISOString(), 26)}${padLeft(gapText, 12)}   ${row.fileName}`);
      }
    });
  }

  console.log('\n' + '-'.repeat(78));
  console.log('GAP HISTOGRAM — every consecutive pair, all guests');
  console.log('-'.repeat(78));
  if (!allGaps.length) {
    console.log('no gaps: every guest has a single row');
    await app.close();
    return;
  }

  const counts = BUCKETS.map(() => 0);
  for (const gap of allGaps) {
    const index = BUCKETS.findIndex((bucket) => gap < bucket.maxSeconds);
    counts[index === -1 ? BUCKETS.length - 1 : index] += 1;
  }

  console.log(`${pad('bucket', 10)}${padLeft('count', 8)}${padLeft('pct', 8)}${padLeft('cumulative', 12)}   distribution`);
  let running = 0;
  BUCKETS.forEach((bucket, index) => {
    running += counts[index];
    const pct = (counts[index] / allGaps.length) * 100;
    const cumulative = (running / allGaps.length) * 100;
    const bar = '#'.repeat(Math.round((counts[index] / allGaps.length) * 40));
    console.log(
      `${pad(bucket.label, 10)}${padLeft(counts[index], 8)}${padLeft(`${pct.toFixed(1)}%`, 8)}${padLeft(`${cumulative.toFixed(1)}%`, 12)}   ${bar}`,
    );
  });
  console.log(`${pad('total', 10)}${padLeft(allGaps.length, 8)}`);

  const sorted = [...allGaps].sort((a, b) => a - b);
  console.log('\nshape:');
  console.log(`  median gap     : ${human(percentile(sorted, 50))}`);
  console.log(`  p90 gap        : ${human(percentile(sorted, 90))}`);
  console.log(`  p99 gap        : ${human(percentile(sorted, 99))}`);
  console.log(`  largest gap    : ${human(sorted[sorted.length - 1])}`);
  const empty = BUCKETS.filter((bucket, index) => counts[index] === 0).map((bucket) => bucket.label);
  console.log(`  empty buckets  : ${empty.length ? empty.join(', ') : 'none'}`);
  console.log(
    '\n  The window belongs in the valley: the last dense bucket is within-batch,\n' +
      '  the first sparse one after it is between-batch. An empty bucket between the\n' +
      '  two is the clearest possible boundary.',
  );

  console.log('\n' + '='.repeat(78));
  console.log('END — nothing was written.');
  console.log('='.repeat(78));

  await app.close();
}

void run();
