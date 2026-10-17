import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { PlanKey } from '../platform.enums';

/**
 * A package on the pricing page. Rows are seeded once at boot and then owned
 * by the platform super-admin, who can rename them and change every price
 * without a deploy — which is the whole point of keeping them in the database
 * rather than in a constants file.
 */
@Entity('plans')
export class PlanEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 32 })
  key!: PlanKey;
  @Column({ length: 80 }) name!: string;
  /** One-line pitch under the name on the pricing card. */
  @Column({ type: 'varchar', nullable: true }) tagline?: string | null;
  @Column({ type: 'text', nullable: true }) description?: string | null;
  /** Bullet points on the card. */
  // JSON keeps a bullet intact when it contains a comma (for example,
  // "Event schedule, venue and transport"). `simple-array` uses commas as
  // its delimiter and silently turns that one bullet into several.
  @Column({ type: 'simple-json', nullable: true }) highlights?: string[] | null;
  /**
   * Prices are stored in minor units (cents) as integers. Floating-point
   * currency is a rounding bug waiting to happen, and both Stripe and PayPal
   * settle in minor units anyway.
   */
  @Column({ type: 'int', default: 0 }) priceMonthly!: number;
  @Column({ type: 'int', default: 0 }) priceYearly!: number;
  /** One-off "pay once, keep it for the wedding" price. 0 = not offered. */
  @Column({ type: 'int', default: 0 }) priceLifetime!: number;
  @Column({ length: 8, default: 'EUR' }) currency!: string;
  /** Renders the "Most popular" ribbon on exactly the plan we want to push. */
  @Column({ default: false }) featured!: boolean;
  @Column({ default: true }) active!: boolean;
  /** Null means the allowance has not been decided; never implies a sold unlimited tier. */
  @Column({ type: 'bigint', nullable: true }) storageLimitBytes!: number | null;
  @Column({ type: 'bigint', nullable: true }) trialStorageLimitBytes!: number | null;
  @Column({ type: 'int', default: 0 }) sortOrder!: number;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}
