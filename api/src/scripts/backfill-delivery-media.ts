import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { AppModule } from '../app.module';
import { ModerationStatus } from '../common/enums';
import { GuestUploadEntity } from '../database/entities';
import { MediaOptimizationService } from '../modules/uploads/media-optimization.service';

/**
 * Controlled, sequential legacy-video backfill.
 *
 * Dry-run is the default and never changes a row or file:
 *   node dist/scripts/backfill-delivery-media.js
 *
 * Explicit execution (one FFmpeg thread, one video at a time):
 *   node dist/scripts/backfill-delivery-media.js --execute
 *
 * Optional safety controls:
 *   --limit=5          process at most five rows
 *   --offset=10        resume after the first ten matching rows
 *   --prewarm-downloads  also pre-generate watermarked downloads (slower)
 *
 * Originals are preserved. Re-running is safe: promoted MP4 rows are not
 * transcoded again, existing posters/downloads are reused, and database URLs
 * are changed only after a smaller playable MP4 has completed successfully.
 */
async function run() {
  const execute = process.argv.includes('--execute');
  const prewarmDownloads = process.argv.includes('--prewarm-downloads');
  const limitArgument = process.argv.find((argument) => argument.startsWith('--limit='));
  const offsetArgument = process.argv.find((argument) => argument.startsWith('--offset='));
  const requestedLimit = Number(limitArgument?.slice('--limit='.length));
  const requestedOffset = Number(offsetArgument?.slice('--offset='.length));
  const limit = Number.isFinite(requestedLimit) && requestedLimit > 0 ? Math.trunc(requestedLimit) : undefined;
  const offset = Number.isFinite(requestedOffset) && requestedOffset >= 0 ? Math.trunc(requestedOffset) : 0;

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const uploads = app.get<Repository<GuestUploadEntity>>(getRepositoryToken(GuestUploadEntity));
  const optimizer = app.get(MediaOptimizationService);
  const rows = await uploads.find({
    where: { mediaType: 'video', status: Not(ModerationStatus.Rejected) },
    order: { createdAt: 'ASC' },
    ...(limit !== undefined ? { take: limit } : {}),
    ...(offset > 0 ? { skip: offset } : {}),
  });

  console.log(`${execute ? 'EXECUTE' : 'DRY RUN'}: ${rows.length} visible video row(s).`);
  if (!execute) {
    for (const row of rows) console.log(`WOULD PROCESS ${row.id} ${row.fileName} ${row.fileUrl ?? ''}`);
    console.log('No files or database rows were changed. Add --execute only after backup and maintenance approval.');
    await app.close();
    return;
  }

  let completed = 0;
  let failed = 0;
  for (const [index, row] of rows.entries()) {
    try {
      console.log(`[${index + 1}/${rows.length}] ${row.id} ${row.fileName}`);
      await optimizer.optimiseExisting(row, prewarmDownloads);
      completed++;
    } catch (error) {
      failed++;
      console.error(`FAILED ${row.id} ${row.fileName}:`, error instanceof Error ? error.message : error);
    }
  }

  console.log(`Completed: ${completed}; failed: ${failed}. Originals were retained.`);
  await app.close();
  if (failed > 0) process.exitCode = 1;
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
