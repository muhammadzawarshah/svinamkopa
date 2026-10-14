import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { PaymentType } from '../../common/enums';

/**
 * A gift/payment option the couple offers for one currency. Guests pick a
 * currency in the Send-gift popup and are then shown this method:
 *   - link    → opens `link` (e.g. PayPal / Wise)
 *   - qr      → shows the uploaded `qrUrl` image to scan
 *   - account → shows the `accountDetails` (bank / IBAN) text
 * `description` is a free note shown alongside (purpose, who to reference, etc).
 */
@Entity('payment_methods')
export class PaymentMethodEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  /**
   * Workspace this row belongs to. Nullable so the column could be added to a
   * live database without a blocking backfill; every row is backfilled to the
   * default workspace at boot and every query filters on it.
   */
  @Index()
  @Column({ type: 'uuid', nullable: true }) tenantId?: string | null;
  @Column({ type: 'varchar', nullable: true }) name?: string | null;
  @Column({ type: 'varchar', nullable: true }) logoUrl?: string | null;
  @Column({ length: 8 }) currency!: string;
  @Column({ type: 'enum', enum: PaymentType, default: PaymentType.Link }) type!: PaymentType;
  @Column({ type: 'varchar', nullable: true }) link?: string | null;
  @Column({ type: 'varchar', nullable: true }) qrUrl?: string | null;
  @Column({ type: 'text', nullable: true }) accountDetails?: string | null;
  @Column({ type: 'text', nullable: true }) description?: string | null;
  @Column({ default: true }) active!: boolean;
  @Column({ default: 0 }) sortOrder!: number;
  @CreateDateColumn() createdAt!: Date;
}
