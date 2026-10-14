import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { ModerationStatus } from '../../common/enums';

@Entity('gallery_items')
export class GalleryItemEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  /**
   * Workspace this row belongs to. Nullable so the column could be added to a
   * live database without a blocking backfill; every row is backfilled to the
   * default workspace at boot and every query filters on it.
   */
  @Index()
  @Column({ type: 'uuid', nullable: true }) tenantId?: string | null;
  @Column() title!: string;
  @Column({ type: 'text', default: '' }) caption!: string;
  @Column() mediaUrl!: string;
  @Column({ default: 'photo' }) mediaType!: string;
  @Column({ type: 'enum', enum: ModerationStatus, default: ModerationStatus.Approved }) status!: ModerationStatus;
  @Column({ type: 'uuid', nullable: true }) eventId?: string;
  @Column({ type: 'int', nullable: true }) width?: number;
  @Column({ type: 'int', nullable: true }) height?: number;
  @Column({ nullable: true }) blurhash?: string;
  @CreateDateColumn() createdAt!: Date;
}
