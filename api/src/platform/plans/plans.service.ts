import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PlanEntity } from '../entities';
import { BillingCycle, PLAN_FEATURES, PlanKey, TRIAL_DAYS } from '../platform.enums';
import { UpdatePlanDto } from './plans.dto';

/**
 * Starting prices, in cents. They exist only to give a fresh install something
 * sensible on the pricing page — once a row is in the database the
 * super-admin's edits own it, and re-seeding never overwrites them.
 */
const SEED: Array<Partial<PlanEntity> & { key: PlanKey }> = [
  {
    key: PlanKey.Memories,
    name: 'Memories',
    tagline: 'The shared photo feed your guests actually use.',
    description:
      'A Facebook-style feed for your day: guests upload photos and videos from their phones, react, comment, and browse stories — no app to install, no account to make.',
    highlights: [
      'Guest photo & video uploads',
      'Facebook-style feed, stories and albums',
      'Reactions and comments',
      'Moderation queue before anything goes public',
      'Download everything in full quality',
    ],
    priceMonthly: 900,
    priceYearly: 9000,
    priceLifetime: 14900,
    sortOrder: 1,
  },
  {
    key: PlanKey.Website,
    name: 'Wedding Website',
    tagline: 'One link that answers every guest question.',
    description:
      'Your own wedding site: the story, the schedule, the venue and travel details, the families, the gift options and a live stream — all editable from your dashboard.',
    highlights: [
      'Custom hero, story and countdown',
      'Event schedule, venue and transport',
      'Family and wedding-party pages',
      'Gift & payment options (link, QR, bank details)',
      'Live stream and multi-language content',
    ],
    priceMonthly: 1200,
    priceYearly: 12000,
    priceLifetime: 19900,
    sortOrder: 2,
  },
  {
    key: PlanKey.Complete,
    name: 'Complete',
    tagline: 'Both, for less than buying them separately.',
    description:
      'The wedding website and the memories feed together, sharing one dashboard, one guest access code and one set of events.',
    highlights: [
      'Everything in Memories',
      'Everything in Wedding Website',
      'One guest login for both',
      'Photos tagged to your real event schedule',
      'Priority support',
    ],
    priceMonthly: 1900,
    priceYearly: 19000,
    priceLifetime: 24900,
    featured: true,
    sortOrder: 3,
  },
];

@Injectable()
export class PlansService {
  constructor(@InjectRepository(PlanEntity) private readonly plans: Repository<PlanEntity>) {}

  /**
   * Inserts any missing package; existing rows (and their prices) are left
   * alone. Called from the application bootstrap rather than `onModuleInit`,
   * because in production the platform tables are created by that same
   * bootstrap and do not exist yet when modules initialise.
   */
  async seed() {
    for (const row of SEED) {
      const existing = await this.plans.findOne({ where: { key: row.key } });
      if (existing) continue;
      await this.plans.save(this.plans.create({ currency: 'EUR', active: true, ...row }));
    }
  }

  /** Public pricing page: only what is on sale, in display order. */
  async listPublic() {
    const rows = await this.plans.find({ where: { active: true }, order: { sortOrder: 'ASC' } }).catch(() => []);
    return rows.map((plan) => this.decorate(plan));
  }

  /** Super-admin view: inactive packages included. */
  async listAll() {
    const rows = await this.plans.find({ order: { sortOrder: 'ASC' } });
    return rows.map((plan) => this.decorate(plan));
  }

  async byKey(key: PlanKey) {
    const plan = await this.plans.findOne({ where: { key } });
    if (!plan) throw new NotFoundException('Package not found');
    return plan;
  }

  async update(id: string, dto: UpdatePlanDto) {
    const plan = await this.plans.findOne({ where: { id } });
    if (!plan) throw new NotFoundException('Package not found');
    Object.assign(plan, dto);
    if (dto.currency) plan.currency = dto.currency.toUpperCase();
    // Exactly one package may wear the "Most popular" ribbon.
    if (dto.featured) {
      await this.plans.update({ featured: true }, { featured: false });
      plan.featured = true;
    }
    return this.decorate(await this.plans.save(plan));
  }

  /** The price a given cycle costs, in minor units. 0 means "not offered". */
  priceFor(plan: PlanEntity, cycle: BillingCycle): number {
    if (cycle === BillingCycle.Monthly) return plan.priceMonthly;
    if (cycle === BillingCycle.Yearly) return plan.priceYearly;
    return plan.priceLifetime;
  }

  /** Adds the derived fields the frontend needs but must not be able to edit. */
  private decorate(plan: PlanEntity) {
    return { ...plan, storageLimitBytes: plan.storageLimitBytes == null ? null : Number(plan.storageLimitBytes), trialStorageLimitBytes: plan.trialStorageLimitBytes == null ? null : Number(plan.trialStorageLimitBytes), trialDays: TRIAL_DAYS, eventLimit: null, features: PLAN_FEATURES[plan.key] ?? [] };
  }
}
