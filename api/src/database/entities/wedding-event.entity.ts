import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('events')
export class WeddingEventEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  /**
   * Workspace this row belongs to. Nullable so the column could be added to a
   * live database without a blocking backfill; every row is backfilled to the
   * default workspace at boot and every query filters on it.
   */
  @Index()
  @Column({ type: 'uuid', nullable: true }) tenantId?: string | null;
  @Column() title!: string;
  @Column() eventDate!: string;
  @Column() eventTime!: string;
  @Column() venue!: string;
  @Column({ type: 'text', default: '' }) description!: string;
  @Column({ default: 0 }) sortOrder!: number;
  @Column({ nullable: true }) streamUrl?: string;
  @Column({ nullable: true }) recordingUrl?: string;
  @Column({ default: false }) isLive!: boolean;
}
