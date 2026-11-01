import { BadRequestException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { PlatformRole } from '../platform.enums';
import type { PlatformPrincipal } from '../auth/platform-user.decorator';
import { StripeProvider } from '../billing/stripe.provider';
import { PartnerCreditsService } from './partner-credits.service';
import { UpdateOrganizerPackageDto } from './organizer-packages.dto';

type Purchase = { id: string; organizationId: string; packageName: string; credits: number; amount: number; currency: string; status: string; providerRef: string | null; providerPaymentRef: string | null; createdAt: string };
type StripeEvent = { type?: string; data?: { object?: { id?: string; payment_status?: string; payment_intent?: string; refunded?: boolean; metadata?: { kind?: string } } } };

@Injectable()
export class OrganizerPackagesService {
  constructor(private readonly db: DataSource, private readonly config: ConfigService,
    private readonly stripe: StripeProvider, private readonly credits: PartnerCreditsService) {}

  list(all = false) {
    return this.db.query(`SELECT * FROM organizer_packages ${all ? '' : 'WHERE active=true'} ORDER BY "sortOrder",id`);
  }

  async update(id: string, dto: UpdateOrganizerPackageDto) {
    const fields = ['name', 'tagline', 'credits', 'price', 'currency', 'active', 'featured'] as const;
    const entries = fields.filter(key => dto[key] !== undefined);
    // Null is meaningful only for an undecided price, never for required fields.
    if (entries.some(key => key !== 'price' && dto[key] === null)) throw new BadRequestException('Required package fields cannot be empty');
    if (dto.currency && !/^[a-z]{3}$/i.test(dto.currency)) throw new BadRequestException('Use a three-letter currency code');
    if (dto.name !== undefined && !dto.name?.trim()) throw new BadRequestException('Enter a package name');
    return this.db.transaction(async manager => {
      const [pack] = await manager.query('SELECT * FROM organizer_packages WHERE id=$1 FOR UPDATE', [id]);
      if (!pack) throw new NotFoundException('Organizer package not found');
      if (entries.length) {
        const values = entries.map(key => key === 'currency' ? dto.currency!.toUpperCase() : key === 'name' ? dto.name!.trim() : dto[key]);
        await manager.query(`UPDATE organizer_packages SET ${entries.map((key, i) => `"${key}"=$${i + 2}`).join(',')} WHERE id=$1`, [id, ...values]);
      }
      const [saved] = await manager.query('SELECT * FROM organizer_packages WHERE id=$1', [id]);
      return saved;
    });
  }

  private organization(user: PlatformPrincipal) {
    if (user.role !== PlatformRole.OrganizerOwner || !user.organizationId) throw new ForbiddenException('Only organizer account owners can buy credits');
    return user.organizationId;
  }

  async purchases(user: PlatformPrincipal): Promise<Purchase[]> {
    const organizationId = this.organization(user);
    return this.db.query('SELECT id,"organizationId","packageName",credits,amount,currency,status,"createdAt" FROM organizer_credit_purchases WHERE "organizationId"=$1 ORDER BY "createdAt" DESC LIMIT 100', [organizationId]);
  }

  async checkout(user: PlatformPrincipal, packageId: string) {
    const organizationId = this.organization(user);
    if (!this.stripe.configured) throw new ServiceUnavailableException('Credit purchases are not available yet. Please contact support.');
    const purchase: Purchase = await this.db.transaction(async manager => {
      await this.credits.lock(manager, organizationId);
      const [pack] = await manager.query('SELECT * FROM organizer_packages WHERE id=$1 AND active=true FOR SHARE', [packageId]);
      if (!pack) throw new NotFoundException('Organizer package not available');
      if (!pack.price) throw new BadRequestException('The price for this package has not been set yet');
      const [row] = await manager.query(`INSERT INTO organizer_credit_purchases ("organizationId","packageId","packageName",credits,amount,currency)
        VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, [organizationId, pack.id, pack.name, pack.credits, pack.price, pack.currency]);
      return row;
    });
    const appUrl = this.config.get<string>('APP_URL', 'http://localhost:3000').replace(/\/$/, '');
    try {
      const session = await this.stripe.createCheckoutSession({
        amount: purchase.amount, currency: purchase.currency, productName: `${purchase.packageName} - ${purchase.credits} wedding credits`,
        description: 'Organizer credits. One credit creates one wedding. Couple website packages are purchased separately.',
        successUrl: `${appUrl}/organizer/credits?purchase=${purchase.id}`,
        cancelUrl: `${appUrl}/organizer/credits?cancelled=1`, reference: purchase.id,
        metadata: { kind: 'organizer_credits', purchaseId: purchase.id }, customerEmail: user.email,
      });
      await this.db.query('UPDATE organizer_credit_purchases SET "providerRef"=$2 WHERE id=$1', [purchase.id, session.id]);
      return { purchaseId: purchase.id, redirectUrl: session.url };
    } catch (error) {
      await this.db.query("UPDATE organizer_credit_purchases SET status='failed' WHERE id=$1 AND status='pending'", [purchase.id]);
      throw error;
    }
  }

  async confirm(user: PlatformPrincipal, purchaseId: string) {
    const organizationId = this.organization(user);
    const [purchase] = await this.db.query('SELECT * FROM organizer_credit_purchases WHERE id=$1 AND "organizationId"=$2', [purchaseId, organizationId]);
    if (!purchase) throw new NotFoundException('Credit purchase not found');
    if (purchase.status === 'pending' && purchase.providerRef) await this.settle(purchase);
    const [current] = await this.db.query('SELECT status FROM organizer_credit_purchases WHERE id=$1', [purchaseId]);
    return { status: current.status, ...(await this.credits.summary(organizationId)) };
  }

  private async settle(purchase: Purchase) {
    const session = await this.stripe.retrieveCheckoutSession(purchase.providerRef!);
    if (!session || session.paymentStatus !== 'paid') return;
    if (session.reference !== purchase.id || session.amount !== purchase.amount || session.currency?.toUpperCase() !== purchase.currency) {
      throw new BadRequestException('Credit payment does not match this purchase');
    }
    await this.db.transaction(async manager => {
      await this.credits.lock(manager, purchase.organizationId);
      const [current] = await manager.query('SELECT status FROM organizer_credit_purchases WHERE id=$1 FOR UPDATE', [purchase.id]);
      if (current.status !== 'pending') return;
      await manager.query(`INSERT INTO organizer_credit_history ("organizationId","entryKey",amount,reason,"paymentId")
        VALUES ($1,$2,$3,'purchase',$4) ON CONFLICT ("entryKey") DO NOTHING`, [purchase.organizationId, `purchase:${purchase.id}`, purchase.credits, purchase.id]);
      await manager.query(`UPDATE organizer_credit_purchases SET status='paid',"providerPaymentRef"=$2 WHERE id=$1`, [purchase.id, session.paymentIntent ?? null]);
    });
  }

  /** Shares the existing signed Stripe webhook; unrelated couple payments use their existing flow. */
  async handleWebhook(raw: Buffer, signature?: string): Promise<boolean> {
    const event = this.stripe.verifyWebhook(raw, signature) as StripeEvent | null;
    if (!event) throw new BadRequestException('Invalid webhook signature');
    const object = event.data?.object;
    if (!object?.id) return false;
    if (event.type === 'charge.refunded' && object.refunded && object.payment_intent) {
      const [purchase] = await this.db.query('SELECT * FROM organizer_credit_purchases WHERE "providerPaymentRef"=$1', [object.payment_intent]);
      if (!purchase) return false;
      await this.db.transaction(async manager => {
        // Refunds must also work for a suspended organization.
        await manager.query('SELECT id FROM organizations WHERE id=$1 FOR UPDATE', [purchase.organizationId]);
        const [current] = await manager.query('SELECT status FROM organizer_credit_purchases WHERE id=$1 FOR UPDATE', [purchase.id]);
        if (current.status !== 'paid') return;
        await manager.query(`INSERT INTO organizer_credit_history ("organizationId","entryKey",amount,reason,"paymentId")
          VALUES ($1,$2,$3,'purchase_refund',$4) ON CONFLICT ("entryKey") DO NOTHING`, [purchase.organizationId, `purchase-refund:${purchase.id}`, -purchase.credits, purchase.id]);
        await manager.query("UPDATE organizer_credit_purchases SET status='refunded' WHERE id=$1", [purchase.id]);
      });
      return true;
    }
    if (object.metadata?.kind !== 'organizer_credits') return false;
    const [purchase] = await this.db.query('SELECT * FROM organizer_credit_purchases WHERE "providerRef"=$1', [object.id]);
    if (!purchase) throw new BadRequestException('Credit payment reference is not available yet; retry this event');
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') await this.settle(purchase);
    if (event.type === 'checkout.session.expired' || event.type === 'checkout.session.async_payment_failed') {
      await this.db.query("UPDATE organizer_credit_purchases SET status='failed' WHERE id=$1 AND status='pending'", [purchase.id]);
    }
    return true;
  }
}
