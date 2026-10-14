import 'reflect-metadata';
import { existsSync } from 'fs';
import { resolve } from 'path';
import { NestFactory } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppModule } from '../app.module';
import { GuestUploadEntity } from '../database/entities';
import { ModerationStatus } from '../common/enums';
import { computeImageMeta } from '../common/image-meta';

/**
 * One-off backfill: fills width/height/blurhash on approved guest_uploads
 * rows that don't have them yet. Production has 160/160 approved rows with
 * null width — every one predates image-meta.ts being wired into the upload
 * flow (confirmed this session: the pipeline itself works correctly when
 * exercised directly, production data just never went through it).
 *
 * Scoped to approved rows only, on purpose — pending/rejected content may
 * still be edited or deleted by moderation before it's ever shown, so there's
 * no reason to spend the sharp/blurhash work on it here.
 *
 * Idempotent: the query only ever selects rows where width IS NULL, so a row
 * that already has values is never re-read or re-written, and re-running
 * after a partial run (or after new approvals land) is always safe.
 *
 * Run locally first:
 *   cd api && npm run build && node dist/scripts/backfill-approved-dimensions.js
 *
 * Do NOT run this against production yet — see the report for the exact
 * command to use there once you're ready.
 */
async function run() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const uploadsDir = resolve(process.cwd(), 'uploads');
  const repo = app.get<Repository<GuestUploadEntity>>(getRepositoryToken(GuestUploadEntity));

  const rows = await repo
    .createQueryBuilder('row')
    .where('row.status = :status', { status: ModerationStatus.Approved })
    .andWhere('row.width IS NULL')
    .getMany();

  console.log(`Found ${rows.length} approved row(s) with no width.`);

  let updated = 0;
  let skippedVideo = 0;
  let skippedNoLocalPath = 0;
  let skippedMissingOnDisk = 0;
  let skippedUnreadable = 0;

  for (const row of rows) {
    if (row.mediaType === 'video') {
      console.log(`SKIP ${row.id} (${row.fileName}): mediaType is video, not a still image.`);
      skippedVideo++;
      continue;
    }
    if (!row.fileUrl || !row.fileUrl.startsWith('/uploads/')) {
      console.log(`SKIP ${row.id} (${row.fileName}): fileUrl "${row.fileUrl ?? ''}" is missing or not a local /uploads/ path.`);
      skippedNoLocalPath++;
      continue;
    }
    const filePath = resolve(uploadsDir, row.fileUrl.slice('/uploads/'.length));
    if (!existsSync(filePath)) {
      console.log(`SKIP ${row.id} (${row.fileName}): original file missing on disk at ${filePath}.`);
      skippedMissingOnDisk++;
      continue;
    }
    const meta = await computeImageMeta(filePath);
    if (!meta.width || !meta.height) {
      console.log(`SKIP ${row.id} (${row.fileName}): sharp could not read dimensions from ${filePath}.`);
      skippedUnreadable++;
      continue;
    }
    await repo.update(row.id, { width: meta.width, height: meta.height, blurhash: meta.blurhash });
    console.log(`OK ${row.id} (${row.fileName}): width=${meta.width} height=${meta.height} blurhash=${meta.blurhash ? 'yes' : 'no'}`);
    updated++;
  }

  const totalSkipped = skippedVideo + skippedNoLocalPath + skippedMissingOnDisk + skippedUnreadable;
  console.log('---');
  console.log(`Updated: ${updated}`);
  console.log(
    `Skipped: ${totalSkipped} (video: ${skippedVideo}, no local file path: ${skippedNoLocalPath}, ` +
    `missing on disk: ${skippedMissingOnDisk}, unreadable: ${skippedUnreadable})`,
  );

  await app.close();
}

run()
  .then(() => process.exit(0))
  .catch((error) => { console.error(error); process.exit(1); });
