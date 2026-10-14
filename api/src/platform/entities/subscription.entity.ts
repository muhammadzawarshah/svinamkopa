import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { BillingCycle, PaymentProvider, PlanKey, SubscriptionStatus } from '../platform.enums';

/**
 * What a tenant is currently entitled to. One row per tenant is the live one
 * (newest `createdAt`); older rows are kept as history for the super-admin's
 * account timeline.
 */
@Entity('subscriptions')
export class SubscriptionEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ type: 'uuid' })
  tenantId!: string;
  @Column({ type: 'varchar', length: 32 }) planKey!: PlanKey;
  @Column({ type: 'varchar', length: 16 }) billingCycle!: BillingCycle;
  @Column({ type: 'varchar', default: SubscriptionStatus.Pending }) status!: SubscriptionStatus;
  @Column({ type: 'varchar', nullable: true }) provider?: PaymentProvider | null;
  /** Stripe checkout session / PayPal order id that activated this row. */
  @Column({ type: 'varchar', nullable: true }) providerRef?: string | null;
  /** Amount agreed at purchase, in minor units — a later price change must
   *  not silently rewrite what an existing customer is paying. */
  @Column({ type: 'int', default: 0 }) amount!: number;
  @Column({ length: 8, default: 'EUR' }) currency!: string;
  @Column({ type: 'timestamptz', nullable: true }) startedAt?: Date | null;
  /** Null for lifetime plans, which never lapse. */
  @Column({ type: 'timestamptz', nullable: true }) expiresAt?: Date | null;
  /** True while the tenant is inside the free evaluation window. */
  @Column({ default: false }) isTrial!: boolean;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}
