import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { ModerationStatus } from '../../common/enums';

@Entity('guest_uploads')
export class GuestUploadEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  /**
   * Workspace this row belongs to. Nullable so the column could be added to a
   * live database without a blocking backfill; every row is backfilled to the
   * default workspace at boot and every query filters on it.
   */
  @Index()
  @Column({ type: 'uuid', nullable: true }) tenantId?: string | null;
  @Column() guestName!: string;
  @Column({ type: 'text' }) caption!: string;
  @Column() fileName!: string;
  @Column({ nullable: true }) fileUrl?: string;
  @Column({ nullable: true }) originalFileUrl?: string;
  @Column({ name: 'voice_note_url', nullable: true }) voiceNoteUrl?: string;
  @Column({ default: 'photo' }) mediaType!: string;
  @Column({ default: 'post' }) contentType!: 'post' | 'story';
  @Column({ type: 'bigint', default: 0 }) fileSizeBytes!: number;
  @Column({ type: 'enum', enum: ModerationStatus, default: ModerationStatus.Pending }) status!: ModerationStatus;
  @Column({ nullable: true }) moderatedBy?: string;
  @Column({ type: 'uuid', nullable: true }) eventId?: string | null;
  // Files selected in one submission share this id. Legacy rows remain null
  // and keep the historical time-window grouping behavior.
  @Column({ type: 'uuid', nullable: true }) postId?: string | null;
  @Column({ type: 'uuid', nullable: true }) guestId?: string | null;
  @Column({ type: 'int', nullable: true }) width?: number;
  @Column({ type: 'int', nullable: true }) height?: number;
  @Column({ nullable: true }) blurhash?: string;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}
