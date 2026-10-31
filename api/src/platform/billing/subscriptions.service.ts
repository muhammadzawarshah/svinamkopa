import type { EntityManager } from 'typeorm';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PlanEntity, SubscriptionEntity } from '../entities';
import {
  BillingCycle,
  PLAN_FEATURES,
  PlanFeature,
  PlanKey,
  PaymentProvider,
  SubscriptionStatus,
  TRIAL_DAYS,
} from '../platform.enums';

/** What a workspace is allowed to do right now. */
export type Entitlement = {
  planKey: PlanKey | null;
  planName: string | null;
  status: SubscriptionStatus | 'none';
  billingCycle: BillingCycle | null;
  features: PlanFeature[];
  isTrial: boolean;
  expiresAt: string | null;
  /** Whole days left before access lapses; null for lifetime plans. */
  daysRemaining: number | null;
  storageLimitBytes: number | null;
  eventLimit: null;
  trialDays: number;
};

const NO_ACCESS: Entitlement = {
  planKey: null,
  planName: null,
  status: 'none',
  billingCycle: null,
  features: [],
  isTrial: false,
  expiresAt: null,
  daysRemaining: null,
  storageLimitBytes: null,
  eventLimit: null,
  trialDays: TRIAL_DAYS,
};

@Injectable()
export class SubscriptionsService {
  constructor(
    @InjectRepository(PlanEntity) private readonly plans: Repository<PlanEntity>,
    @InjectRepository(SubscriptionEntity) private readonly subscriptions: Repository<SubscriptionEntity>,
  ) {}

  /** The workspace's newest subscription row, paid or not. */
  current(tenantId: string) {
    return this.subscriptions.findOne({ where: { tenantId }, order: { createdAt: 'DESC' } });
  }

  /**
   * Picks the live subscription out of rows already loaded, newest first.
   *
   * Exported for the list screens — an organiser's wedding list and the
   * platform account table both batch-load subscriptions and would otherwise
   * each re-implement "which row counts", and drift from what the API gate
   * actually enforces.
   */
  static pickEffective(newestFirst: SubscriptionEntity[]): SubscriptionEntity | null {
    if (!newestFirst.length) return null;
    return newestFirst.find((row) => SubscriptionsService.usable(row)) ?? newestFirst[0];
  }

  /** Whether a row is currently paying for access. */
  static usable(subscription: SubscriptionEntity): boolean {
    const expired = !!subscription.expiresAt && new Date(subscription.expiresAt).getTime() <= Date.now();
    if (expired) return false;
    return (
      subscription.status === SubscriptionStatus.Active ||
      // A cancelled plan keeps working until the paid period actually runs out.
      subscription.status === SubscriptionStatus.Cancelled
    );
  }

  private isUsable(subscription: SubscriptionEntity): boolean {
    return SubscriptionsService.usable(subscription);
  }

  /**
   * The row that actually decides what a workspace may do right now.
   *
   * Not simply the newest one. Starting a checkout writes a `pending` row, and
   * treating the newest row as authoritative meant the moment a customer
   * clicked "Buy" their live site went dark — through the whole redirect to
   * the provider, and permanently if they changed their mind. The newest
   * *usable* row wins instead, so an existing package keeps working until a
   * payment actually replaces it.
   *
   * Falls back to the newest row when nothing is usable, so the dashboard can
   * still report "pending" or "expired" rather than "no package at all".
   */
  async effective(tenantId: string): Promise<SubscriptionEntity | null> {
    const rows = await this.subscriptions
      .find({ where: { tenantId }, order: { createdAt: 'DESC' }, take: 25 })
      .catch(() => []);
    return SubscriptionsService.pickEffective(rows);
  }

  /**
   * Resolves what a workspace may use. A row whose `expiresAt` has passed is
   * flipped to `expired` here rather than by a scheduled job — entitlements
   * are read on every gated request, so the check is already happening.
   */
  async entitlement(tenantId: string): Promise<Entitlement> {
    const subscription = await this.effective(tenantId).catch(() => null);
    if (!subscription) return NO_ACCESS;

    const expired =
      !!subscription.expiresAt && new Date(subscription.expiresAt).getTime() <= Date.now();
    if (expired && subscription.status === SubscriptionStatus.Active) {
      subscription.status = SubscriptionStatus.Expired;
      await this.subscriptions.save(subscription).catch(() => null);
    }

    const usable = this.isUsable(subscription);
    const plan = await this.plans.findOne({ where: { key: subscription.planKey } });
    const allowance = subscription.isTrial ? plan?.trialStorageLimitBytes : plan?.storageLimitBytes;

    return {
      planKey: subscription.planKey,
      planName: plan?.name ?? null,
      storageLimitBytes: allowance == null ? null : Number(allowance),
      eventLimit: null,
      trialDays: TRIAL_DAYS,
      status: expired ? SubscriptionStatus.Expired : subscription.status,
      billingCycle: subscription.billingCycle,
      features: usable ? PLAN_FEATURES[subscription.planKey] ?? [] : [],
      isTrial: subscription.isTrial,
      expiresAt: subscription.expiresAt ? new Date(subscription.expiresAt).toISOString() : null,
      daysRemaining: subscription.expiresAt
        ? Math.max(0, Math.ceil((new Date(subscription.expiresAt).getTime() - Date.now()) / 86_400_000))
        : null,
    };
  }

  /**
   * Every new workspace starts on a full-feature trial so people can build
   * their site before deciding which package to buy. It is a real
   * subscription row, which means expiry and gating need no special case.
   */
  startTrial(tenantId: string, manager?: EntityManager) {
    const repository = manager?.getRepository(SubscriptionEntity) ?? this.subscriptions;
    const expiresAt = new Date(Date.now() + TRIAL_DAYS * 86_400_000);
    return repository.save(
      repository.create({
        tenantId,
        planKey: PlanKey.Complete,
        billingCycle: BillingCycle.Monthly,
        status: SubscriptionStatus.Active,
        amount: 0,
        currency: 'EUR',
        isTrial: true,
        startedAt: new Date(),
        expiresAt,
      }),
    );
  }

  /** Records an intent to buy. Nothing is unlocked until payment confirms. */
  createPending(input: {
    tenantId: string;
    planKey: PlanKey;
    billingCycle: BillingCycle;
    provider: PaymentProvider;
    amount: number;
    currency: string;
  }) {
    return this.subscriptions.save(
      this.subscriptions.create({
        ...input,
        status: SubscriptionStatus.Pending,
        isTrial: false,
      }),
    );
  }

  /**
   * Turns a confirmed payment into access. Called from both the Stripe webhook
   * and the PayPal capture, and safe to call twice for the same payment: an
   * already-active row with the same providerRef is returned untouched, which
   * is what stops duplicate webhook deliveries from stacking up extra time.
   */
  async activate(subscriptionId: string, providerRef: string, manager?: EntityManager): Promise<SubscriptionEntity | null> {
    const repository = manager?.getRepository(SubscriptionEntity) ?? this.subscriptions;
    const subscription = await repository.findOne({ where: { id: subscriptionId } });
    if (!subscription) return null;
    if (subscription.status === SubscriptionStatus.Active && subscription.providerRef === providerRef) {
      return subscription;
    }
    const now = new Date();
    subscription.status = SubscriptionStatus.Active;
    subscription.providerRef = providerRef;
    subscription.isTrial = false;
    subscription.startedAt = now;
    subscription.expiresAt = this.expiryFor(subscription.billingCycle, now);
    return repository.save(subscription);
  }

  /**
   * Owner-initiated cancel: access continues until the paid period ends.
   *
   * Acts on the live package rather than the newest row — an abandoned
   * checkout leaves a newer `pending` row behind, and cancelling that would
   * silently do nothing while the customer believes they have cancelled.
   */
  async cancel(tenantId: string) {
    const subscription = await this.effective(tenantId);
    if (!subscription || subscription.status !== SubscriptionStatus.Active) return null;
    subscription.status = SubscriptionStatus.Cancelled;
    return this.subscriptions.save(subscription);
  }

  /** Super-admin override: grant a package without taking a payment. */
  async grant(tenantId: string, planKey: PlanKey, billingCycle: BillingCycle) {
    const now = new Date();
    return this.subscriptions.save(
      this.subscriptions.create({
        tenantId,
        planKey,
        billingCycle,
        status: SubscriptionStatus.Active,
        amount: 0,
        currency: 'EUR',
        isTrial: false,
        startedAt: now,
        expiresAt: this.expiryFor(billingCycle, now),
      }),
    );
  }

  private expiryFor(cycle: BillingCycle, from: Date): Date | null {
    if (cycle === BillingCycle.Lifetime) return null;
    const expiry = new Date(from);
    if (cycle === BillingCycle.Monthly) expiry.setMonth(expiry.getMonth() + 1);
    else expiry.setFullYear(expiry.getFullYear() + 1);
    return expiry;
  }

  /** Newest-first history for one workspace, for the super-admin timeline. */
  history(tenantId: string) {
    return this.subscriptions.find({ where: { tenantId }, order: { createdAt: 'DESC' }, take: 50 });
  }
}
