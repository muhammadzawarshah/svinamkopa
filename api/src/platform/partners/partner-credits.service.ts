import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { PaymentEntity, SubscriptionEntity } from '../entities';
import { BillingCycle, PaymentStatus, PlanKey, SubscriptionStatus, TenantStatus, TRIAL_DAYS } from '../platform.enums';

/** Free weddings every new organiser starts with. */
export const INITIAL_WEDDING_CREDITS = 2;

@Injectable()
export class PartnerCreditsService {
  constructor(private readonly db: DataSource) {}

  async initialize(manager: EntityManager, organizationId: string) {
    await manager.query(`INSERT INTO organizer_credit_history ("organizationId", "entryKey", amount, reason)
      VALUES ($1, $2, $3, 'initial') ON CONFLICT ("entryKey") DO NOTHING`,
      [organizationId, `initial:${organizationId}`, INITIAL_WEDDING_CREDITS]);
  }

  async lock(manager: EntityManager, organizationId: string, admin = false) {
    const rows = await manager.query('SELECT status FROM organizations WHERE id=$1 FOR UPDATE', [organizationId]);
    if (!rows.length) throw new NotFoundException('Organiser account not found');
    if (!admin && rows[0].status !== TenantStatus.Active) throw new ForbiddenException('This organiser account is suspended');
    await this.initialize(manager, organizationId);
    return rows[0].status;
  }

  /** True while the organiser's live monthly plan is an unlimited one. */
  async unlimited(manager: Pick<EntityManager, 'query'>, organizationId: string): Promise<boolean> {
    const rows = await manager.query(`SELECT 1 FROM organizer_subscriptions s JOIN organizer_packages p ON p.id=s."packageId"
      WHERE s."organizationId"=$1 AND s.status IN ('active','past_due') AND p.unlimited=true LIMIT 1`, [organizationId]);
    return rows.length > 0;
  }

  async balance(manager: EntityManager, organizationId: string): Promise<number> {
    const [row] = await manager.query('SELECT COALESCE(SUM(amount),0)::int AS balance FROM organizer_credit_history WHERE "organizationId"=$1', [organizationId]);
    return row.balance;
  }

  async summary(organizationId: string, admin = false) {
    return this.db.transaction(async manager => {
      const status = await this.lock(manager, organizationId, admin);
      const balance = await this.balance(manager, organizationId);
      const history = await manager.query(`SELECT id,amount,reason,"tenantId","createdAt",note${admin ? ',"actorUserId"' : ''} FROM organizer_credit_history
        WHERE "organizationId"=$1 ORDER BY "createdAt" DESC,id DESC LIMIT 100`, [organizationId]);
      const [totals] = await manager.query(`SELECT COUNT(*) FILTER (WHERE reason='referral')::int AS referrals,
        COUNT(*) FILTER (WHERE reason='wedding')::int AS "creditsUsed" FROM organizer_credit_history WHERE "organizationId"=$1`, [organizationId]);
      const unlimited = await this.unlimited(manager, organizationId);
      // Weddings on an unlimited plan spend no credit, so count the weddings themselves.
      const [{ weddings }] = await manager.query('SELECT COUNT(*)::int AS weddings FROM tenants WHERE "organizationId"=$1', [organizationId]);
      return { balance, unlimited, weddings, initialCredits: INITIAL_WEDDING_CREDITS, ...totals, canCreateWedding: (unlimited || balance > 0) && status === TenantStatus.Active, history };
    });
  }

  /** Append an audited movement; lock against wedding spending and payment rewards. */
  async adjustByAdmin(organizationId: string, actorUserId: string, input: { amount: number; expectedBalance: number; requestId: string; note: string }) {
    if (!Number.isInteger(input.amount) || input.amount === 0 || Math.abs(input.amount) > 1000000 ||
        !Number.isInteger(input.expectedBalance) || !input.note?.trim() || input.note.trim().length > 240 ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.requestId)) {
      throw new BadRequestException('Enter a non-zero whole number of credits and a reason.');
    }
    await this.db.transaction(async manager => {
      await this.lock(manager, organizationId, true);
      const key = `admin-adjustment:${input.requestId}`;
      const [existing] = await manager.query('SELECT "organizationId",amount,note,"actorUserId" FROM organizer_credit_history WHERE "entryKey"=$1', [key]);
      if (existing) {
        if (existing.organizationId !== organizationId || existing.amount !== input.amount || existing.note !== input.note.trim() || existing.actorUserId !== actorUserId)
          throw new ConflictException('This adjustment reference has already been used. Reload the balance.');
        return; // A retried save must not change the balance a second time.
      }
      const balance = await this.balance(manager, organizationId);
      if (balance !== input.expectedBalance) throw new ConflictException('Credits changed while you were editing. Reload the balance and try again.');
      if (input.amount < 0 && balance + input.amount < 0) throw new BadRequestException('You cannot remove more credits than the current balance.');
      if (balance + input.amount > 2147483647) throw new BadRequestException('The resulting balance is too large.');
      await manager.query(`INSERT INTO organizer_credit_history ("organizationId","entryKey",amount,reason,note,"actorUserId")
        VALUES ($1,$2,$3,'admin_adjustment',$4,$5)`, [organizationId, key, input.amount, input.note.trim(), actorUserId]);
    });
    return this.summary(organizationId, true);
  }

  /** All provisioning uses this transaction: failed weddings never spend credits. */
  async createWedding<T>(organizationId: string, provision: (manager: EntityManager) => Promise<{ tenantId: string; result: T }>): Promise<T> {
    return this.db.transaction(async manager => {
      await this.lock(manager, organizationId);
      // Unlimited plans (Studio, Agency) create weddings without spending credits.
      const unlimited = await this.unlimited(manager, organizationId);
      if (!unlimited && await this.balance(manager, organizationId) <= 0) {
        throw new ForbiddenException('You have no wedding credits left. Subscribe to a monthly plan, wait for your next monthly credits, or refer a paying couple to earn another credit. Existing weddings remain accessible.');
      }
      const { tenantId, result } = await provision(manager);
      if (!unlimited) {
        await manager.query(`INSERT INTO organizer_credit_history ("organizationId","entryKey",amount,reason,"tenantId")
          VALUES ($1,$2,-1,'wedding',$3)`, [organizationId, `wedding:${tenantId}`, tenantId]);
      }
      return result;
    });
  }

  /** One reward per wedding, and per client identity across the programme. No reward for organiser purchases. */
  async rewardPayment(payment: PaymentEntity, manager?: EntityManager) {
    const buyerEmail = payment.checkoutEmail ?? payment.payerEmail;
    if (payment.status !== PaymentStatus.Paid || payment.amount <= 0 || !payment.organizationId || !buyerEmail) return;
    const apply = async (manager: EntityManager) => {
      const [current] = await manager.query('SELECT status FROM platform_payments WHERE id=$1 FOR UPDATE', [payment.id]);
      if (current?.status !== PaymentStatus.Paid) return;
      await this.lock(manager, payment.organizationId!);
      const clients = await manager.query(`SELECT u.id FROM tenant_members m JOIN platform_users u ON u.id=m."userId"
        JOIN tenants t ON t.id=m."tenantId"
        WHERE m."tenantId"=$1 AND t."organizationId"=$2 AND m.role IN ('client_owner','client_member')
        AND lower(u.email)=lower($3) AND u.active=true
        AND u.role NOT IN ('organizer_owner','organizer_staff','platform_super_admin','platform_support') LIMIT 1`,
        [payment.tenantId, payment.organizationId, buyerEmail]);
      if (!clients.length) return;
      // A single client cannot farm credits by purchasing several weddings.
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`partner-client:${clients[0].id}`]);
      const existing = await manager.query(`SELECT id FROM organizer_credit_history WHERE "entryKey"=$1 OR (reason='referral' AND "tenantId"=$2)`,
        [`referral-client:${clients[0].id}`, payment.tenantId]);
      if (existing.length) return;
      await manager.query(`INSERT INTO organizer_credit_history ("organizationId","entryKey",amount,reason,"tenantId","paymentId")
        VALUES ($1,$2,1,'referral',$3,$4) ON CONFLICT ("entryKey") DO NOTHING`,
        [payment.organizationId, `referral-client:${clients[0].id}`, payment.tenantId, payment.id]);
    };
    if (manager) await apply(manager);
    else await this.db.transaction(apply);
  }

  /** Start the couple's two days on first handover, even if the organiser prepared the site earlier. */
  async startCoupleTrial(tenantId: string) {
    await this.db.transaction(async manager => {
      const [tenant] = await manager.query('SELECT "organizationId" FROM tenants WHERE id=$1 FOR UPDATE', [tenantId]);
      if (!tenant?.organizationId) return;
      const started = await manager.query(`INSERT INTO organizer_couple_trials ("tenantId") VALUES ($1)
        ON CONFLICT ("tenantId") DO NOTHING RETURNING "tenantId"`, [tenantId]);
      if (!started.length) return;
      // Handover must never replace a paid or complimentary package.
      const paid = await manager.query(`SELECT id FROM subscriptions WHERE "tenantId"=$1 AND "isTrial"=false
        AND status IN ('active','cancelled','expired') LIMIT 1`, [tenantId]);
      if (paid.length) return;
      const now = new Date();
      await manager.getRepository(SubscriptionEntity).save(manager.create(SubscriptionEntity, {
        tenantId, planKey: PlanKey.Complete, billingCycle: BillingCycle.Monthly, status: SubscriptionStatus.Active,
        amount: 0, currency: 'EUR', isTrial: true, startedAt: now,
        expiresAt: new Date(now.getTime() + TRIAL_DAYS * 86_400_000),
      }));
    });
  }

  /** The ledger keeps the original reward and its reversal for audit. */
  async reverseReward(paymentId: string, manager?: EntityManager) {
    const apply = async (manager: EntityManager) => {
      const rows = await manager.query(`SELECT "organizationId" FROM organizer_credit_history WHERE "paymentId"=$1 AND reason='referral'`, [paymentId]);
      if (!rows.length) return;
      await this.lock(manager, rows[0].organizationId);
      await manager.query(`INSERT INTO organizer_credit_history ("organizationId","entryKey",amount,reason,"tenantId","paymentId")
        SELECT "organizationId",$2,-1,'refund',"tenantId","paymentId" FROM organizer_credit_history
        WHERE "paymentId"=$1 AND reason='referral' ON CONFLICT ("entryKey") DO NOTHING`, [paymentId, `refund:${paymentId}`]);
    };
    if (manager) await apply(manager);
    else await this.db.transaction(apply);
  }
}
