import 'reflect-metadata';
import { resolve } from 'path';
import { NestFactory } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppModule } from '../app.module';
import { GalleryItemEntity, GuestUploadEntity } from '../database/entities';
import { computeImageMeta } from '../common/image-meta';

/**
 * One-off maintenance job (brief section 15 step 3 / section 11): computes
 * correct EXIF-rotated width/height/blurhash and generates the three webp
 * derivatives for every existing photo row that's missing dimensions —
 * every row currently in the database, since `computeImageMeta` has been
 * silently failing on every upload until this step's fix (see the
 * esModuleInterop fix in tsconfig.json / common/image-meta.ts).
 *
 * Run after `npm run build`:
 *   node dist/scripts/backfill-image-meta.js
 *
 * Safe to re-run — only touches rows where width or height is still null,
 * so a partial/interrupted run can just be re-run.
 */
async function run() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const uploadsDir = resolve(process.cwd(), 'uploads');

  const guestUploads = app.get<Repository<GuestUploadEntity>>(getRepositoryToken(GuestUploadEntity));
  const galleryItems = app.get<Repository<GalleryItemEntity>>(getRepositoryToken(GalleryItemEntity));

  await backfillGuestUploads(guestUploads, uploadsDir);
  await backfillGalleryItems(galleryItems, uploadsDir);

  await app.close();
}

function filePathFor(uploadsDir: string, url: string): string | null {
  if (!url.startsWith('/uploads/')) return null; // external/absolute URL, not a local file we can read
  return resolve(uploadsDir, url.slice('/uploads/'.length));
}

async function backfillGuestUploads(repo: Repository<GuestUploadEntity>, uploadsDir: string) {
  const rows = await repo
    .createQueryBuilder('row')
    .where('row.width IS NULL OR row.height IS NULL')
    .getMany();
  console.log(`[guest_uploads] ${rows.length} row(s) missing dimensions`);

  let updated = 0;
  let skipped = 0;
  for (const row of rows) {
    if (row.mediaType === 'video' || !row.fileUrl) { skipped++; continue; }
    const filePath = filePathFor(uploadsDir, row.fileUrl);
    if (!filePath) { skipped++; continue; }
    const meta = await computeImageMeta(filePath);
    if (!meta.width || !meta.height) { skipped++; continue; }
    await repo.update(row.id, { width: meta.width, height: meta.height, blurhash: meta.blurhash });
    updated++;
  }
  console.log(`[guest_uploads] updated ${updated}, skipped ${skipped}`);
}

async function backfillGalleryItems(repo: Repository<GalleryItemEntity>, uploadsDir: string) {
  const rows = await repo
    .createQueryBuilder('row')
    .where('row.width IS NULL OR row.height IS NULL')
    .getMany();
  console.log(`[gallery_items] ${rows.length} row(s) missing dimensions`);

  let updated = 0;
  let skipped = 0;
  for (const row of rows) {
    if (row.mediaType === 'video' || !row.mediaUrl) { skipped++; continue; }
    const filePath = filePathFor(uploadsDir, row.mediaUrl);
    if (!filePath) { skipped++; continue; }
    const meta = await computeImageMeta(filePath);
    if (!meta.width || !meta.height) { skipped++; continue; }
    await repo.update(row.id, { width: meta.width, height: meta.height, blurhash: meta.blurhash });
    updated++;
  }
  console.log(`[gallery_items] updated ${updated}, skipped ${skipped}`);
}

run()
  .then(() => process.exit(0))
  .catch((error) => { console.error(error); process.exit(1); });
