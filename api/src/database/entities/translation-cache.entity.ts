import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

/**
 * Caches AI translations of the couple's content so we only pay to translate a
 * given string once per target language. Key = sha256 of `lang::sourceText`.
 */
@Entity('translation_cache')
export class TranslationCacheEntity {
  @PrimaryColumn({ length: 64 })
  hash!: string;

  @Column({ length: 8 })
  lang!: string;

  @Column({ type: 'text' })
  translated!: string;

  @CreateDateColumn()
  createdAt!: Date;
}
