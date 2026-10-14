import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('support_questions')
export class SupportQuestionEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  /**
   * Workspace this row belongs to. Nullable so the column could be added to a
   * live database without a blocking backfill; every row is backfilled to the
   * default workspace at boot and every query filters on it.
   */
  @Index()
  @Column({ type: 'uuid', nullable: true }) tenantId?: string | null;
  @Column({ default: 'Guest' }) askedBy!: string;
  @Column({ type: 'text' }) question!: string;
  @Column({ type: 'text', nullable: true }) answer?: string;
  @Column({ nullable: true }) answeredBy?: string;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}

// A keyword is unique per workspace, not globally — two couples may both
// have a "parking" FAQ.
@Index(['tenantId', 'keyword'], { unique: true })
@Entity('faq_entries')
export class FaqEntryEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  /**
   * Workspace this row belongs to. Nullable so the column could be added to a
   * live database without a blocking backfill; every row is backfilled to the
   * default workspace at boot and every query filters on it.
   */
  @Index()
  @Column({ type: 'uuid', nullable: true }) tenantId?: string | null;
  @Column() keyword!: string;
  @Column({ type: 'text' }) answer!: string;
  @Column({ default: true }) active!: boolean;
}
