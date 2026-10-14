import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { TenantMemberRole } from '../platform.enums';

/**
 * A platform account's link to one wedding. This is how a couple's own login
 * is connected to the workspace their organiser built for them, and how an
 * agency's staff are given one wedding rather than all of them.
 *
 * It deliberately does not replace `platform_users.tenantId`: that column
 * still marks a direct-signup couple's own workspace, and this table is the
 * many-to-many on top of it.
 */
@Index(['tenantId', 'userId'], { unique: true })
@Entity('tenant_members')
export class TenantMemberEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ type: 'uuid' })
  tenantId!: string;
  @Index()
  @Column({ type: 'uuid' })
  userId!: string;
  @Column({ type: 'varchar', default: TenantMemberRole.ClientOwner }) role!: TenantMemberRole;
  /**
   * Which admin sections this member may edit, using the same keys and the
   * same meaning as `access_codes.permissions`: `null` is full access and an
   * empty array is read-only. The organiser sets this per wedding when they
   * hand the site over, which is the "what can my client change?" decision.
   */
  @Column({ type: 'simple-array', nullable: true }) permissions?: string[] | null;
  /** The organiser account that added them, for the account timeline. */
  @Column({ type: 'uuid', nullable: true }) invitedByUserId?: string | null;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}
