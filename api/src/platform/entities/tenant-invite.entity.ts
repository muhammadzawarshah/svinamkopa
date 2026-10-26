import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { TenantMemberRole } from '../platform.enums';

/**
 * A pending invitation, in one of two shapes.
 *
 * With a `tenantId` it is "your wedding site is ready" — the organiser's
 * invitation to a client, and accepting it joins them to that one wedding.
 * With an `organizationId` it is "join the team" — an invitation into the
 * organiser's business, where the weddings come later, one assignment at a
 * time. Exactly one of the two is ever set.
 *
 * They share a table because they share everything that matters: a single-use
 * hashed token, an expiry, and an acceptance that creates the account. Two
 * tables would mean two copies of that logic drifting apart.
 */
@Entity('tenant_invites')
export class TenantInviteEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  /** The wedding being handed over. Null for a team invitation. */
  @Index()
  @Column({ type: 'uuid', nullable: true })
  tenantId?: string | null;
  /** The business being joined. Null for a client invitation. */
  @Index()
  @Column({ type: 'uuid', nullable: true })
  organizationId?: string | null;
  @Column({ type: 'varchar', nullable: true }) jobRole?: string | null;
  @Column({ length: 160 }) email!: string;
  /**
   * SHA-256 of the token that went out in the link, never the token itself.
   * A leaked database must not hand out working invitations, and we never need
   * to show the original again — a lost link is re-sent, not recovered.
   */
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 64 })
  tokenHash!: string;
  @Column({ type: 'varchar', default: TenantMemberRole.ClientOwner }) role!: TenantMemberRole;
  /** Carried onto the membership on acceptance. See TenantMemberEntity. */
  @Column({ type: 'simple-array', nullable: true }) permissions?: string[] | null;
  @Column({ type: 'uuid', nullable: true }) invitedByUserId?: string | null;
  @Column({ type: 'timestamptz' }) expiresAt!: Date;
  /** Set once; a second acceptance of the same link is refused. */
  @Column({ type: 'timestamptz', nullable: true }) acceptedAt?: Date | null;
  @CreateDateColumn() createdAt!: Date;
}
