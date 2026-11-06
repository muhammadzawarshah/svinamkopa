import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * One piece of landing page text changed by the platform owner.
 *
 * Only changes live here. The text the product ships with is in the website
 * code (web/src/lib/landing-i18n.ts); a field with no row shows that text, so
 * deleting a row puts the original back.
 */
@Entity('landing_copy')
export class LandingCopyEntity {
  /** `${lang}:${key}`, e.g. `lv:hero.title1`. */
  @PrimaryColumn({ length: 120 })
  id!: string;
  @Column({ length: 8 }) lang!: string;
  /** Path into the landing copy, e.g. `hero.title1` or `faq.items.2.a`. */
  @Column({ length: 100 }) key!: string;
  @Column({ type: 'text' }) value!: string;
  @Column({ type: 'varchar', nullable: true }) updatedBy?: string | null;
  @UpdateDateColumn({ type: 'timestamptz' }) updatedAt!: Date;
}
