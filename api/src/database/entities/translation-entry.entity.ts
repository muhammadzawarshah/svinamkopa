import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * One stored translation: the exact text shown on the site (`source`) and
 * what it becomes in `lang`. Rows are written by the AI the first time a text
 * is seen, and can then be corrected by a super admin. A corrected row
 * (`origin = 'admin'`) is never replaced by the AI again.
 *
 * Replaces `translation_cache`, which kept only a hash of the source text, so
 * nobody could see or fix what had been stored.
 */
@Entity('translation_entries')
export class TranslationEntryEntity {
  /** sha256 of `lang::source` (trimmed). */
  @PrimaryColumn({ length: 64 })
  hash!: string;

  @Column({ length: 8 })
  lang!: string;

  @Column({ type: 'text' })
  source!: string;

  @Column({ type: 'text' })
  translated!: string;

  /** 'ai' for machine translations, 'admin' once a super admin has corrected it. */
  @Column({ length: 16, default: 'ai' })
  origin!: string;

  /** Email of the super admin who last corrected it. */
  @Column({ type: 'varchar', length: 160, nullable: true })
  updatedBy!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
