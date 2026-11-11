import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { BillingCycle, PaymentProvider, PaymentStatus, PlanKey } from '../platform.enums';

/**
 * A money movement, recorded when checkout starts and updated when the
 * provider confirms. Kept even for failed and abandoned attempts so the
 * super-admin's revenue view reflects reality rather than only the wins.
 */
@Entity('platform_payments')
export class PaymentEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ type: 'uuid' })
  tenantId!: string;
  @Column({ type: 'uuid', nullable: true }) subscriptionId?: string | null;
  @Column({ type: 'varchar', length: 16 }) provider!: PaymentProvider;
  /**
   * Provider-side id (Stripe checkout session, PayPal order). Unique so a
   * webhook delivered twice — which both providers do on purpose — cannot
   * create a second payment row or extend a subscription twice.
   */
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 160 })
  providerRef!: string;
  @Column({ type: 'varchar', nullable: true }) providerPaymentRef?: string | null;
  @Column({ type: 'varchar', default: PaymentStatus.Pending }) status!: PaymentStatus;
  @Column({ type: 'varchar', length: 32 }) planKey!: PlanKey;
  @Column({ type: 'varchar', length: 16 }) billingCycle!: BillingCycle;
  /** Minor units, matching the plan price at the moment of checkout. */
  @Column({ type: 'int' }) amount!: number;
  @Column({ length: 8, default: 'EUR' }) currency!: string;
  /** Authenticated buyer at checkout; provider billing email may differ. */
  @Column({ type: 'varchar', nullable: true }) checkoutEmail?: string | null;
  @Column({ type: 'varchar', nullable: true }) payerEmail?: string | null;
  /**
   * The organiser behind this purchase, if any — null when a couple bought
   * their own wedding directly. Denormalised from the tenant so the commission
   * report is one query, and so it survives the wedding being deleted.
   */
  @Index()
  @Column({ type: 'uuid', nullable: true })
  organizationId?: string | null;
  /**
   * The commission this purchase earned its organiser, in basis points and in
   * minor units — both snapshotted at checkout. Stored rather than computed on
   * read because the organisation's rate can change, and what somebody was
   * owed on a purchase they already made must not change with it.
   */
  @Column({ type: 'int', default: 0 }) commissionRate!: number;
  @Column({ type: 'int', default: 0 }) commissionAmount!: number;
  /** Organiser-referral discount given on this sale, snapshotted at checkout
   *  (basis points and minor units). `amount` is already net of it. */
  @Column({ type: 'int', default: 0 }) discountRate!: number;
  @Column({ type: 'int', default: 0 }) discountAmount!: number;
  @Column({ type: 'timestamptz', nullable: true }) paidAt?: Date | null;
  @CreateDateColumn() createdAt!: Date;
}
