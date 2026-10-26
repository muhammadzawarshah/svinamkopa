import type { SiteDesign } from '../../platform/customization/customization.types';
﻿import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('wedding_config')
export class WeddingConfigEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  /**
   * Workspace this row belongs to. Nullable so the column could be added to a
   * live database without a blocking backfill; every row is backfilled to the
   * default workspace at boot and every query filters on it.
   */
  @Index()
  @Column({ type: 'uuid', nullable: true }) tenantId?: string | null;
  @Column({ type: 'jsonb', nullable: true }) siteCustomization?: SiteDesign | null;
  @Column({ type: 'varchar', nullable: true }) logoUrl?: string | null;
  @Column({ default: 'Aija' }) brideName!: string;
  @Column({ default: 'Abhi' }) groomName!: string;
  @Column({ nullable: true }) weddingDate?: string;
  @Column({ nullable: true }) venueName?: string;
  @Column({ nullable: true }) venueAddress?: string;
  /** The venue's own website (optional) — shown as a link in the venue section. */
  @Column({ nullable: true }) venueUrl?: string;
  @Column({ type: 'text', nullable: true }) transportDescription?: string;
  @Column({ nullable: true }) mapUrl?: string;
  @Column({ nullable: true }) streamUrl?: string;
  @Column({ nullable: true }) liveTitle?: string;
  @Column({ default: false }) liveIsActive!: boolean;
  @Column({ nullable: true }) giftUrl?: string;
  @Column({ default: 'Passport Invitation' }) themeName!: string;

  // Home hero section — all editable from the admin "Wedding details" panel.
  /** Small label above the couple's names (e.g. "Passport Invitation"). */
  @Column({ nullable: true }) heroEyebrow?: string;
  /** Sentence shown under the names. */
  @Column({ type: 'text', nullable: true }) heroTagline?: string;
  /** Text on the main call-to-action button (e.g. "Begin the journey"). */
  @Column({ nullable: true }) heroCtaLabel?: string;
  /** Full-bleed background photo behind the hero. */
  @Column({ nullable: true }) heroBackgroundUrl?: string;
  /** Framed couple photo shown in the hero. */
  @Column({ nullable: true }) heroPhotoUrl?: string;
  /** Cover image shown only on the memories feed. */
  @Column({ nullable: true }) memoriesCoverUrl?: string;
}


