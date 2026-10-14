import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Append-only login log for the super-admin's "Logins" view. Failures are
 * recorded too — a burst of them against one email is the signal worth seeing.
 */
@Entity('platform_login_events')
export class LoginEventEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  /** Null when the email matched no account. */
  @Column({ type: 'uuid', nullable: true }) userId?: string | null;
  @Index()
  @Column({ length: 160 })
  email!: string;
  @Column({ type: 'uuid', nullable: true }) tenantId?: string | null;
  @Column({ default: false }) success!: boolean;
  @Column({ type: 'varchar', nullable: true }) ip?: string | null;
  @Column({ type: 'varchar', nullable: true }) userAgent?: string | null;
  @CreateDateColumn() createdAt!: Date;
}
