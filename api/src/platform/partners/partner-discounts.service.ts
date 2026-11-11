import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

export type DiscountTier = { id?: string; minPaidWeddings: number; discountPercent: number };
type Querier = Pick<EntityManager, 'query'>;

const toPercent = (rate: number) => rate / 100;
const toRate = (percent: number) => Math.round(percent * 100);

/**
 * Partner discounts the super-admin controls.
 *
 * - Organiser discount: tiers by "paid weddings" — weddings an organiser
 *   created whose couple went on to buy a package. Reaching a tier takes that
 *   percentage off the organiser's monthly subscription.
 * - Couple discount: what a couple pays less because they came through an
 *   organiser. One platform default, overridable per organiser.
 */
@Injectable()
export class PartnerDiscountsService {
  constructor(private readonly db: DataSource) {}

  async settings(querier: Querier = this.db) {
    const [row] = await querier.query('SELECT "coupleDiscountRate" FROM partner_discount_settings WHERE id=1');
    const tiers = await querier.query('SELECT id,"minPaidWeddings","discountRate" FROM organizer_discount_tiers ORDER BY "minPaidWeddings"');
    return {
      coupleDiscountPercent: toPercent(row?.coupleDiscountRate ?? 0),
      tiers: tiers.map((tier: { id: string; minPaidWeddings: number; discountRate: number }) => ({
        id: tier.id, minPaidWeddings: tier.minPaidWeddings, discountPercent: toPercent(tier.discountRate),
      })),
    };
  }

  async updateSettings(input: { coupleDiscountPercent: number; tiers: DiscountTier[] }) {
    const seen = new Set<number>();
    for (const tier of input.tiers) {
      if (!Number.isInteger(tier.minPaidWeddings) || tier.minPaidWeddings < 1 || tier.minPaidWeddings > 100000) {
        throw new BadRequestException('Each tier needs a whole number of paid weddings from 1 upwards.');
      }
      if (!(tier.discountPercent > 0 && tier.discountPercent <= 100)) throw new BadRequestException('Each tier discount must be between 0.01% and 100%.');
      if (seen.has(tier.minPaidWeddings)) throw new BadRequestException('Two tiers cannot start at the same number of weddings.');
      seen.add(tier.minPaidWeddings);
    }
    if (!(input.coupleDiscountPercent >= 0 && input.coupleDiscountPercent <= 100)) throw new BadRequestException('Couple discount must be between 0% and 100%.');
    await this.db.transaction(async manager => {
      await manager.query('UPDATE partner_discount_settings SET "coupleDiscountRate"=$1,"updatedAt"=now() WHERE id=1', [toRate(input.coupleDiscountPercent)]);
      await manager.query('DELETE FROM organizer_discount_tiers');
      for (const tier of input.tiers) {
        await manager.query('INSERT INTO organizer_discount_tiers ("minPaidWeddings","discountRate") VALUES ($1,$2)', [tier.minPaidWeddings, toRate(tier.discountPercent)]);
      }
    });
    return this.settings();
  }

  /** Distinct weddings of this organiser whose couple has a paid, unrefunded package. */
  async paidWeddings(organizationId: string, querier: Querier = this.db): Promise<number> {
    const [row] = await querier.query(`SELECT COUNT(DISTINCT p."tenantId")::int AS count FROM platform_payments p
      JOIN tenants t ON t.id=p."tenantId" AND t."organizationId"=$1
      WHERE p."organizationId"=$1 AND p.status='paid' AND p.amount>0`, [organizationId]);
    return row?.count ?? 0;
  }

  /** The organiser's current tier, and the next one to aim for. */
  async organizerDiscount(organizationId: string, querier: Querier = this.db) {
    const [paidWeddings, tiers] = await Promise.all([
      this.paidWeddings(organizationId, querier),
      querier.query('SELECT "minPaidWeddings","discountRate" FROM organizer_discount_tiers ORDER BY "minPaidWeddings"') as Promise<Array<{ minPaidWeddings: number; discountRate: number }>>,
    ]);
    const reached = tiers.filter(tier => tier.minPaidWeddings <= paidWeddings);
    const rate = reached.reduce((best, tier) => Math.max(best, tier.discountRate), 0);
    const next = tiers.find(tier => tier.minPaidWeddings > paidWeddings && tier.discountRate > rate);
    return {
      paidWeddings, rate, percent: toPercent(rate),
      next: next ? { minPaidWeddings: next.minPaidWeddings, discountPercent: toPercent(next.discountRate), remaining: next.minPaidWeddings - paidWeddings } : null,
    };
  }

  /** Rate for a couple's purchase: 0 for a wedding no organiser created. */
  async coupleDiscountRate(tenantId: string, querier: Querier = this.db): Promise<{ organizationId: string | null; rate: number }> {
    const [row] = await querier.query(`SELECT t."organizationId", o."coupleDiscountRate" AS "orgRate", s."coupleDiscountRate" AS "defaultRate"
      FROM tenants t LEFT JOIN organizations o ON o.id=t."organizationId" CROSS JOIN partner_discount_settings s
      WHERE t.id=$1 AND s.id=1`, [tenantId]);
    if (!row?.organizationId) return { organizationId: null, rate: 0 };
    return { organizationId: row.organizationId, rate: row.orgRate ?? row.defaultRate ?? 0 };
  }

  /** Per-organiser couple discount; null returns the organiser to the default. */
  async setOrganizationCoupleDiscount(organizationId: string, percent: number | null) {
    if (percent !== null && !(percent >= 0 && percent <= 100)) throw new BadRequestException('Couple discount must be between 0% and 100%.');
    const rows = await this.db.query('UPDATE organizations SET "coupleDiscountRate"=$2 WHERE id=$1 RETURNING id', [organizationId, percent === null ? null : toRate(percent)]);
    if (!rows.length) throw new NotFoundException('Organiser account not found');
    return this.organizationSummary(organizationId);
  }

  /** Everything the console shows about one organiser's discounts. */
  async organizationSummary(organizationId: string) {
    const [org] = await this.db.query('SELECT "coupleDiscountRate" FROM organizations WHERE id=$1', [organizationId]);
    if (!org) throw new NotFoundException('Organiser account not found');
    const [settings, organizer] = await Promise.all([this.settings(), this.organizerDiscount(organizationId)]);
    return {
      organizerDiscount: organizer,
      coupleDiscount: {
        percent: org.coupleDiscountRate === null ? settings.coupleDiscountPercent : toPercent(org.coupleDiscountRate),
        override: org.coupleDiscountRate === null ? null : toPercent(org.coupleDiscountRate),
        defaultPercent: settings.coupleDiscountPercent,
      },
    };
  }
}
