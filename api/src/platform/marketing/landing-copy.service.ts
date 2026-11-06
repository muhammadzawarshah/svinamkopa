import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { LandingCopyEntity } from '../entities';

export const LANDING_LANGS = ['en', 'lv'] as const;
export type LandingLang = (typeof LANDING_LANGS)[number];

/** A path into the landing copy: `hero.title1`, `faq.items.2.a`. */
const KEY = /^[A-Za-z][A-Za-z0-9]*(\.[A-Za-z0-9]+){0,4}$/;
const MAX_VALUE = 6000;
const MAX_CHANGES = 400;

/**
 * Landing page text changed by the platform owner. The website owns the
 * default text and its structure; this only stores the fields that differ.
 */
@Injectable()
export class LandingCopyService {
  constructor(@InjectRepository(LandingCopyEntity) private readonly rows: Repository<LandingCopyEntity>) {}

  /** `{ en: { 'hero.title1': '…' }, lv: { … } }` — what the landing page merges in. */
  async overrides(): Promise<Record<LandingLang, Record<string, string>>> {
    const result: Record<LandingLang, Record<string, string>> = { en: {}, lv: {} };
    for (const row of await this.rows.find()) {
      if ((LANDING_LANGS as readonly string[]).includes(row.lang)) result[row.lang as LandingLang][row.key] = row.value;
    }
    return result;
  }

  /** Every changed field with who changed it and when, for the console. */
  async details() {
    const rows = await this.rows.find({ order: { updatedAt: 'DESC' } });
    return rows.map((row) => ({ lang: row.lang, key: row.key, value: row.value, updatedBy: row.updatedBy ?? null, updatedAt: row.updatedAt }));
  }

  /**
   * Applies a batch of changes for one language. A string sets the field;
   * null puts the original text back.
   */
  async save(lang: string, changes: Record<string, string | null>, adminEmail: string) {
    if (!(LANDING_LANGS as readonly string[]).includes(lang)) throw new BadRequestException('Unsupported language');
    if (!changes || typeof changes !== 'object' || Array.isArray(changes)) throw new BadRequestException('Nothing to save');
    const entries = Object.entries(changes);
    if (!entries.length) return this.overrides();
    if (entries.length > MAX_CHANGES) throw new BadRequestException('Too many changes at once');

    const upserts: LandingCopyEntity[] = [];
    const resets: string[] = [];
    for (const [key, value] of entries) {
      if (!KEY.test(key) || key.length > 100) throw new BadRequestException(`Invalid field: ${key}`);
      if (value === null) {
        resets.push(`${lang}:${key}`);
        continue;
      }
      if (typeof value !== 'string') throw new BadRequestException(`Invalid text for ${key}`);
      const text = value.replace(/\r\n/g, '\n');
      if (!text.trim()) throw new BadRequestException(`“${key}” cannot be empty. Use “Restore original” instead.`);
      if (text.length > MAX_VALUE) throw new BadRequestException(`“${key}” is too long`);
      upserts.push(this.rows.create({ id: `${lang}:${key}`, lang, key, value: text, updatedBy: adminEmail }));
    }
    await this.rows.manager.transaction(async (manager) => {
      if (resets.length) await manager.delete(LandingCopyEntity, { id: In(resets) });
      if (upserts.length) await manager.save(LandingCopyEntity, upserts);
    });
    return this.overrides();
  }
}
