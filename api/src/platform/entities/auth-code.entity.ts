import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** What a one-time code is proving: a new account's email, a sign-in, or a password reset. */
export type AuthCodePurpose = 'signup' | 'login' | 'reset';

/**
 * A six-digit code emailed to prove someone holds an account's inbox.
 *
 * The browser keeps an opaque `challenge` that names the row; the code itself
 * arrives by email. Only hashes of both are stored, so a leaked database
 * neither identifies a pending sign-in nor hands out a working code.
 */
@Entity('platform_auth_codes')
export class AuthCodeEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 64 })
  challengeHash!: string;
  @Index()
  @Column({ type: 'uuid' })
  userId!: string;
  @Column({ type: 'varchar', length: 16 }) purpose!: AuthCodePurpose;
  @Column({ type: 'varchar', length: 64 }) codeHash!: string;
  /** Wrong guesses so far; the code stops working after a handful. */
  @Column({ type: 'int', default: 0 }) attempts!: number;
  @Column({ type: 'timestamptz' }) sentAt!: Date;
  @Column({ type: 'timestamptz' }) expiresAt!: Date;
  /** Set once. A code cannot be used twice. */
  @Column({ type: 'timestamptz', nullable: true }) usedAt?: Date | null;
  @CreateDateColumn() createdAt!: Date;
}
