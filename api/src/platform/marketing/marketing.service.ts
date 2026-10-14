import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { unlink } from 'fs/promises';
import { resolve } from 'path';
import { Repository } from 'typeorm';
import { SiteAssetEntity } from '../entities';
import { MARKETING_SLOTS, MARKETING_SLOT_KEYS } from '../platform.enums';

@Injectable()
export class MarketingService {
  constructor(
    @InjectRepository(SiteAssetEntity) private readonly assets: Repository<SiteAssetEntity>,
  ) {}

  private assertSlot(key: string) {
    if (!MARKETING_SLOT_KEYS.includes(key)) {
      throw new BadRequestException('That is not an image slot on the marketing page');
    }
  }

  /**
   * The overrides only — `{ hero: '/uploads/…' }`.
   *
   * Slots the owner has never replaced are simply absent, and the page falls
   * back to the file it ships with. Returning a full map with built-in paths
   * would mean the API deciding where the frontend keeps its own assets.
   */
  async overrides(): Promise<Record<string, string>> {
    const rows = await this.assets.find().catch(() => []);
    return Object.fromEntries(rows.map((row) => [row.key, row.url]));
  }

  /** Every slot with its current state, for the console's grid. */
  async list() {
    const overrides = await this.overrides();
    const rows = await this.assets.find().catch(() => []);
    const byKey = new Map(rows.map((row) => [row.key, row]));
    return MARKETING_SLOTS.map((slot) => ({
      ...slot,
      url: overrides[slot.key] ?? null,
      updatedBy: byKey.get(slot.key)?.updatedBy ?? null,
      updatedAt: byKey.get(slot.key)?.updatedAt ?? null,
    }));
  }

  /**
   * Points a slot at a newly uploaded file.
   *
   * The file it replaces is deleted afterwards — these are large photographs
   * and nothing else ever references them, so keeping every superseded hero
   * image would grow the disk for no one's benefit. A failed delete is
   * ignored: an orphaned file is untidy, a failed request is worse.
   */
  async replace(key: string, url: string, updatedBy?: string | null) {
    this.assertSlot(key);
    const existing = await this.assets.findOne({ where: { key } });
    const previous = existing?.url;

    const saved = existing
      ? await this.assets.save(Object.assign(existing, { url, updatedBy: updatedBy ?? null }))
      : await this.assets.save(this.assets.create({ key, url, updatedBy: updatedBy ?? null }));

    if (previous && previous !== url) await this.removeFile(previous);
    return { key: saved.key, url: saved.url, updatedAt: saved.updatedAt };
  }

  /** Drops the override so the slot falls back to the shipped image. */
  async reset(key: string) {
    this.assertSlot(key);
    const existing = await this.assets.findOne({ where: { key } });
    if (!existing) return { key, url: null };
    await this.assets.delete({ key });
    await this.removeFile(existing.url);
    return { key, url: null };
  }

  private async removeFile(url: string) {
    // Only ever inside the uploads directory, and never a path that tries to
    // climb out of it.
    const name = url.replace(/^\/uploads\//, '');
    if (!url.startsWith('/uploads/') || name.includes('/') || name.includes('..')) return;
    await unlink(resolve(process.cwd(), 'uploads', name)).catch(() => undefined);
  }
}
