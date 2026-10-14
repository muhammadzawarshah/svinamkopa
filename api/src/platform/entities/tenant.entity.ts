import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { TenantStatus } from '../platform.enums';

/**
 * One customer's site. Every piece of wedding content (config, events, family,
 * gallery, uploads, logins) carries this id, which is how two accounts share
 * one database without ever seeing each other's photos.
 */
@Entity('tenants')
export class TenantEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  /** Display name of the workspace, e.g. "Aija & Abhi". */
  @Column({ length: 120 }) name!: string;
  /**
   * URL key: `/s/<slug>` and the `X-Tenant` header both resolve through this.
   * Lowercase, unique, never reused after deletion.
   */
  @Index({ unique: true })
  @Column({ length: 64 })
  slug!: string;
  @Column({ type: 'varchar', default: TenantStatus.Active }) status!: TenantStatus;
  /**
   * The organiser business that owns this wedding, or null when the couple
   * signed up for themselves. Every organiser-side listing filters on it, so
   * one agency can never enumerate another's clients.
   */
  @Index()
  @Column({ type: 'uuid', nullable: true }) organizationId?: string | null;
  /** The couple's contact address, captured when the organiser creates the
   *  wedding and pre-filled into the client invitation. */
  @Column({ type: 'varchar', nullable: true }) clientEmail?: string | null;
  /**
   * The wedding day, denormalised from `wedding_config` purely so an
   * organiser's list of twelve weddings can be sorted and filtered without
   * twelve joins into tenant-scoped content.
   */
  @Column({ type: 'date', nullable: true }) weddingDate?: string | null;
  /** Denormalised owner email so the super-admin list needs no join. */
  @Column({ type: 'varchar', nullable: true }) ownerEmail?: string | null;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}
