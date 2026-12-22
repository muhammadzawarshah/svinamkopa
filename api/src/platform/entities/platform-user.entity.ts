import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { PlatformRole } from '../platform.enums';

/**
 * Someone who signed up on the product site. Deliberately a separate table
 * from `access_codes`: those are per-wedding guest/organiser logins handed out
 * by a customer, these are the customers themselves.
 */
@Entity('platform_users')
export class PlatformUserEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index({ unique: true })
  @Column({ length: 160 })
  email!: string;
  @Column({ type: 'varchar', length: 25, nullable: true }) contactNumber?: string | null;
  @Column({ type: 'varchar', nullable: true }) jobRole?: string | null;
  /** bcrypt hash — the plaintext password is never stored or logged. */
  @Column({ type: 'varchar' }) passwordHash!: string;
  @Column({ length: 120 }) fullName!: string;
  @Column({ type: 'varchar', default: PlatformRole.Owner }) role!: PlatformRole;
  /**
   * The workspace this user owns outright: a direct-signup couple's own
   * wedding. Null for platform super-admins, for organiser accounts (their
   * weddings hang off the organisation) and for clients (theirs hangs off
   * `tenant_members`).
   */
  @Column({ type: 'uuid', nullable: true }) tenantId?: string | null;
  /** The organiser business this user belongs to. Set for organiser owners
   *  and their staff; null for couples, clients and super-admins. */
  @Index()
  @Column({ type: 'uuid', nullable: true }) organizationId?: string | null;
  @Column({ default: true }) active!: boolean;
  /**
   * Bumped on password change; carried in the JWT and re-checked on every
   * request, so changing a password really does end existing sessions.
   */
  @Column({ type: 'int', default: 0 }) tokenVersion!: number;
  @Column({ type: 'timestamptz', nullable: true }) lastLoginAt?: Date | null;
  /** Set once the user dismisses the first-visit free-trial welcome banner/modal. */
  @Column({ type: 'timestamptz', nullable: true }) trialWelcomeSeenAt?: Date | null;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}
