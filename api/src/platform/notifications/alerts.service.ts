import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { SubscriptionsService } from '../billing/subscriptions.service';
import { PlanEntity, SubscriptionEntity } from '../entities';
import { SubscriptionStatus } from '../platform.enums';
import { NotificationsService } from './notifications.service';

/** Storage warnings, highest first: only the highest level crossed is sent. */
const STORAGE_LEVELS = [100, 90, 80] as const;
/** Days before the end of a package at which a reminder goes out. */
const EXPIRY_REMINDERS = [7, 1] as const;
const HOUR = 3_600_000;
const DAY = 86_400_000;

function size(bytes: number) {
  if (bytes >= 1_000_000_000) return `${(bytes / 1_000_000_000).toFixed(1)} GB`;
  return `${(bytes / 1_000_000).toFixed(bytes >= 10_000_000 ? 0 : 1)} MB`;
}

/**
 * The automatic notifications: storage filling up and packages running out.
 *
 * Both are checked hourly across every wedding, and storage is also checked
 * straight after each upload so the 80% warning arrives while the customer is
 * still uploading. Every message carries a dedupe key tied to the package, so
 * repeated checks — or several API processes — never send the same one twice,
 * and a new package starts its warnings afresh.
 */
@Injectable()
export class AlertsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(AlertsService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly db: DataSource,
    private readonly notifications: NotificationsService,
    private readonly subscriptions: SubscriptionsService,
    @InjectRepository(SubscriptionEntity) private readonly subscriptionRepo: Repository<SubscriptionEntity>,
    @InjectRepository(PlanEntity) private readonly plans: Repository<PlanEntity>,
  ) {}

  onApplicationBootstrap() {
    // First sweep shortly after boot, then hourly. `unref` so a pending timer
    // never holds the process open on shutdown.
    const first = setTimeout(() => void this.sweep(), 60_000);
    first.unref();
    this.timer = setInterval(() => void this.sweep(), HOUR);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      const tenants = (await this.db.query(
        `SELECT DISTINCT "tenantId" FROM subscriptions
         WHERE status IN ($1,$2,$3) AND ("expiresAt" IS NULL OR "expiresAt" > now() - interval '3 days')`,
        [SubscriptionStatus.Active, SubscriptionStatus.Cancelled, SubscriptionStatus.Expired],
      )) as Array<{ tenantId: string }>;
      for (const { tenantId } of tenants) {
        await this.checkExpiry(tenantId).catch((error) => this.logger.warn(`Expiry check ${tenantId}: ${String(error)}`));
        await this.checkStorage(tenantId).catch((error) => this.logger.warn(`Storage check ${tenantId}: ${String(error)}`));
      }
    } catch (error) {
      this.logger.warn(`Alert sweep failed: ${String(error)}`);
    } finally {
      this.running = false;
    }
  }

  /** Warns the wedding's owners when storage passes 80%, 90% and 100%. */
  async checkStorage(tenantId: string) {
    const rows = await this.subscriptionRepo.find({ where: { tenantId }, order: { createdAt: 'DESC' }, take: 25 });
    const current = SubscriptionsService.pickEffective(rows);
    if (!current || !SubscriptionsService.usable(current)) return;

    const plan = await this.plans.findOne({ where: { key: current.planKey } });
    const limit = Number((current.isTrial ? plan?.trialStorageLimitBytes : plan?.storageLimitBytes) ?? 0);
    if (!limit) return;

    const [usage] = (await this.db.query(
      `SELECT COALESCE(SUM(bytes),0) AS used FROM tenant_storage_files
       WHERE "tenantId" = $1 AND ("expiresAt" IS NULL OR "expiresAt" > now())`,
      [tenantId],
    )) as Array<{ used: string }>;
    const used = Number(usage?.used ?? 0);
    const percent = Math.floor((used / limit) * 100);
    const level = STORAGE_LEVELS.find((threshold) => percent >= threshold);
    if (!level) return;

    const full = level >= 100;
    await this.notifications.notifyTenant(tenantId, {
      type: 'storage',
      title: full ? 'Your wedding storage is full' : `Your wedding storage is ${level}% full`,
      body: full
        ? `All ${size(limit)} is in use, so new photos and videos cannot be uploaded. Upgrade your package to keep collecting memories.`
        : `${size(used)} of ${size(limit)} is used. Upgrade your package before it fills up so guests can keep uploading.`,
      dedupeKey: `storage-${level}-${current.id}`,
    });
  }

  /** Reminds the owners before a package (or trial) ends, and when it has ended. */
  async checkExpiry(tenantId: string) {
    const rows = await this.subscriptionRepo.find({ where: { tenantId }, order: { createdAt: 'DESC' }, take: 25 });
    const current = SubscriptionsService.pickEffective(rows);
    if (!current) return;
    const plan = await this.plans.findOne({ where: { key: current.planKey } });
    const name = current.isTrial ? 'free trial' : `${plan?.name ?? current.planKey} package`;

    if (SubscriptionsService.usable(current)) {
      if (!current.expiresAt) return;
      const left = new Date(current.expiresAt).getTime() - Date.now();
      // Smallest reminder that applies, so a 2-day trial gets only "tomorrow".
      const reminder = [...EXPIRY_REMINDERS].reverse().find((days) => left <= days * DAY);
      if (!reminder) return;
      const cancelled = current.status === SubscriptionStatus.Cancelled;
      await this.notifications.notifyTenant(tenantId, {
        type: 'expiry',
        title: reminder === 1 ? `Your ${name} ends tomorrow` : `Your ${name} ends in ${reminder} days`,
        body: current.isTrial
          ? 'Choose a package to keep your wedding website and memories online.'
          : cancelled
            ? 'You cancelled this package. Renew it if you want everything to stay online.'
            : 'Renew or upgrade your package to keep everything online without a break.',
        dedupeKey: `expiry-${reminder}-${current.id}`,
      });
      return;
    }

    // Nothing usable: tell them once that the most recent package has ended,
    // but not for packages that ended long before this feature existed.
    const ended = rows.find(
      (row) =>
        row.status !== SubscriptionStatus.Pending &&
        !!row.expiresAt &&
        new Date(row.expiresAt).getTime() <= Date.now(),
    );
    if (!ended?.expiresAt || Date.now() - new Date(ended.expiresAt).getTime() > 3 * DAY) return;
    const endedPlan = await this.plans.findOne({ where: { key: ended.planKey } });
    await this.notifications.notifyTenant(tenantId, {
      type: 'expiry',
      title: ended.isTrial ? 'Your free trial has ended' : `Your ${endedPlan?.name ?? ended.planKey} package has expired`,
      body: 'Your photos and details are safe. Choose a package to bring your wedding website and memories back online.',
      dedupeKey: `expired-${ended.id}`,
    });
  }
}
