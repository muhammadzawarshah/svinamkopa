import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/// Home hero carousel slide, managed by organisers from the admin dashboard.
@Entity('carousel_slides')
export class CarouselSlideEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  /**
   * Workspace this row belongs to. Nullable so the column could be added to a
   * live database without a blocking backfill; every row is backfilled to the
   * default workspace at boot and every query filters on it.
   */
  @Index()
  @Column({ type: 'uuid', nullable: true }) tenantId?: string | null;
  @Column() imageUrl!: string;
  @Column({ type: 'text', default: '' }) caption!: string;
  @Column({ default: 0 }) sortOrder!: number;
  @Column({ default: true }) active!: boolean;
  @CreateDateColumn() createdAt!: Date;
}
