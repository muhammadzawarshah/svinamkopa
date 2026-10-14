import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/**
 * Free-form knowledge the organisers/admins write for the AI assistant. When a
 * guest's question isn't covered by the live wedding data or the FAQs, the
 * chatbot also consults these notes before forwarding the question to a human.
 */
@Entity('ai_notes')
export class AiNoteEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  /**
   * Workspace this row belongs to. Nullable so the column could be added to a
   * live database without a blocking backfill; every row is backfilled to the
   * default workspace at boot and every query filters on it.
   */
  @Index()
  @Column({ type: 'uuid', nullable: true }) tenantId?: string | null;
  @Column({ default: '' }) title!: string;
  @Column({ type: 'text' }) content!: string;
  @Column({ default: '' }) createdBy!: string;
  @Column({ default: true }) active!: boolean;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}
