import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * A pending "set a new password" link.
 *
 * Only the hash of the token is stored, never the token itself: a leaked
 * database must not hand out working password resets, and there is never a
 * reason to show the original again — a lost link is re-requested, not
 * recovered.
 */
@Entity('password_resets')
export class PasswordResetEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ type: 'uuid' })
  userId!: string;
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 64 })
  tokenHash!: string;
  @Column({ type: 'timestamptz' }) expiresAt!: Date;
  /** Set once. A second use of the same link is refused. */
  @Column({ type: 'timestamptz', nullable: true }) usedAt?: Date | null;
  @CreateDateColumn() createdAt!: Date;
}
