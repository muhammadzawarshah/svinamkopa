import { Column, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/**
 * An image on the public marketing page, replaced by the platform owner.
 *
 * Only overrides live here. A slot with no row falls back to the file shipped
 * in `public/marketing/`, so the page always has something to show — a fresh
 * install, or a deleted override, is never a broken image.
 *
 * Deliberately not tenant-scoped: this is the product's own front page, not
 * any one wedding's.
 */
@Entity('site_assets')
export class SiteAssetEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  /** Which slot: `hero`, `couple`, `ribbon-3`… See MARKETING_SLOTS. */
  @Index({ unique: true })
  @Column({ length: 32 })
  key!: string;
  /** Where the uploaded file landed, e.g. `/uploads/1735-421.jpg`. */
  @Column({ type: 'varchar' }) url!: string;
  /** Email of whoever last replaced it, for the console's own audit trail. */
  @Column({ type: 'varchar', nullable: true }) updatedBy?: string | null;
  @UpdateDateColumn() updatedAt!: Date;
}
