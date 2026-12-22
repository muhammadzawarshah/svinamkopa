import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { TenantStatus } from '../platform.enums';

/**
 * A wedding organiser's business. One organisation owns many weddings — that
 * is the whole reason it exists: `tenants` is one wedding, and an agency
 * running twelve of them needs a single account, a single login and one place
 * to see all twelve.
 *
 * Couples who sign up for themselves have no organisation; their tenant simply
 * carries a null `organizationId`, which is what keeps the original
 * direct-to-couple signup working untouched.
 */
@Entity('organizations')
export class OrganizationEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  /** Trading name, e.g. "Lahore Wedding Co." — shown across the console. */
  @Column({ length: 120 }) name!: string;
  /** URL key, reserved the same way tenant slugs are so the two never clash. */
  @Index({ unique: true })
  @Column({ length: 64 })
  slug!: string;
  /** The account that created it; always an `organizer_owner` platform user. */
  @Index()
  @Column({ type: 'uuid' })
  ownerUserId!: string;
  @Column({ type: 'varchar', nullable: true }) logoUrl?: string | null;
  /** Where receipts go. Defaults to the owner's login email. */
  @Column({ type: 'varchar', nullable: true }) billingEmail?: string | null;
  /**
   * What this organiser earns on every package bought for a wedding they run.
   *
   * Basis points, not a percentage: money everywhere else in this schema is an
   * integer in minor units, and a float rate would put rounding error into a
   * figure somebody is owed. 1500 = 15%, 250 = 2.5%, 0 = no commission, which
   * is what every organisation starts on.
   *
   * The rate is only ever a default for *future* purchases — each payment
   * keeps its own copy, so raising or lowering this never rewrites what has
   * already been earned.
   */
  @Column({ type: 'int', default: 0 }) commissionRate!: number;
  /**
   * Discount, in basis points, that couples of this organiser's weddings get
   * on their own packages. Null falls back to the platform-wide default the
   * super-admin sets in `partner_discount_settings`.
   */
  @Column({ type: 'int', nullable: true }) coupleDiscountRate?: number | null;
  /** Suspending an organisation takes every wedding it owns dark with it. */
  @Column({ type: 'varchar', default: TenantStatus.Active }) status!: TenantStatus;
  /** Start of the organiser's 2-day free evaluation window. */
  @Column({ type: 'timestamptz', nullable: true }) trialStartedAt?: Date | null;
  /** End of the organiser's 2-day free evaluation window. */
  @Column({ type: 'timestamptz', nullable: true }) trialExpiresAt?: Date | null;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}
