import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('family_members')
export class FamilyMemberEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  /**
   * Workspace this row belongs to. Nullable so the column could be added to a
   * live database without a blocking backfill; every row is backfilled to the
   * default workspace at boot and every query filters on it.
   */
  @Index()
  @Column({ type: 'uuid', nullable: true }) tenantId?: string | null;
  @Column() name!: string;
  @Column() relation!: string;
  @Column() side!: string;
  @Column({ type: 'text', nullable: true }) description?: string;
  /** Primary/thumbnail image (first of `images`, kept for backward compat). */
  @Column({ nullable: true }) imageUrl?: string;
  /** All photos for this member — shown as an iPhone-style gallery on the site. */
  @Column({ type: 'simple-array', nullable: true }) images?: string[] | null;
  /** Whether the relationship tag (e.g. "Father") shows on the site. */
  @Column({ default: true }) showRelation!: boolean;
  @Column({ default: 0 }) sortOrder!: number;
}
