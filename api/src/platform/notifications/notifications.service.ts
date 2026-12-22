import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager } from 'typeorm';
import { PlatformRole } from '../platform.enums';
import { PushProvider } from './push.provider';

export type NotificationType = 'storage' | 'expiry' | 'billing' | 'announcement' | 'task_completed' | 'task_assigned' | 'task_overdue'
  /** Platform-owner alerts: someone created an account. */
  | 'signup_couple' | 'signup_organizer'
  /** Super-admin only: a new email or reply arrived in a connected company mailbox. */
  | 'mail_received';

export type NotificationInput = {
  type: NotificationType;
  title: string;
  body: string;
  tenantId?: string | null;
  /**
   * Makes a notification send at most once per user — "storage 80%" for one
   * subscription, "expires tomorrow" for one period. Hourly checks repeat
   * themselves; this is what keeps them from repeating to the customer.
   */
  dedupeKey?: string | null;
  batchId?: string | null;
};

/** Who a super-admin announcement goes to. */
export type Audience = 'all' | 'couples' | 'organizers' | 'email' | 'wedding';

/**
 * In-app notifications, with a push to the user's phones on top.
 *
 * Every notification is a row per recipient, so the inbox works with no push
 * configured at all and read state is per person. Push is layered on: each
 * newly written row is also sent to that user's registered devices.
 */
@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly db: DataSource, private readonly push: PushProvider) {}

  async onModuleInit() {
    try {
      await this.db.query(`CREATE TABLE IF NOT EXISTS platform_notifications (
        id uuid PRIMARY KEY, "userId" uuid NOT NULL, "tenantId" uuid, type varchar(24) NOT NULL,
        title text NOT NULL, body text NOT NULL, "dedupeKey" text, "batchId" uuid,
        "createdAt" timestamptz NOT NULL DEFAULT now(), "readAt" timestamptz)`);
      await this.db.query(`CREATE UNIQUE INDEX IF NOT EXISTS platform_notifications_dedupe
        ON platform_notifications ("userId", "dedupeKey") WHERE "dedupeKey" IS NOT NULL`);
      await this.db.query(`CREATE INDEX IF NOT EXISTS platform_notifications_inbox
        ON platform_notifications ("userId", "createdAt" DESC)`);
      await this.db.query(`CREATE TABLE IF NOT EXISTS platform_notification_batches (
        id uuid PRIMARY KEY, title text NOT NULL, body text NOT NULL, audience text NOT NULL,
        "recipientCount" integer NOT NULL DEFAULT 0, "sentByUserId" uuid,
        "createdAt" timestamptz NOT NULL DEFAULT now())`);
      await this.db.query(`CREATE TABLE IF NOT EXISTS platform_device_tokens (
        token text PRIMARY KEY, "userId" uuid NOT NULL, platform varchar(16) NOT NULL,
        "updatedAt" timestamptz NOT NULL DEFAULT now())`);
      await this.db.query('CREATE INDEX IF NOT EXISTS platform_device_tokens_user ON platform_device_tokens ("userId")');
    } catch (error) {
      this.logger.warn(`Could not ensure notification tables: ${String(error)}`);
    }
  }

  get pushConfigured() {
    return this.push.configured;
  }

  /**
   * Writes one notification per user and pushes the ones that are new. A user
   * who already has this `dedupeKey` is skipped silently.
   */
  async notifyUsers(userIds: string[], input: NotificationInput): Promise<number> {
    const created = await this.enqueueUsers(this.db.manager, userIds, input);
    await this.pushToUsers(created, input);
    return created.length;
  }

  /** Enqueue inside the caller's transaction, so completion and inbox agree. */
  async enqueueUsers(manager: EntityManager, userIds: string[], input: NotificationInput): Promise<string[]> {
    const unique = [...new Set(userIds)];
    if (!unique.length) return [];

    const created: string[] = [];
    for (const userId of unique) {
      const rows = (await manager.query(
        `WITH inserted AS (INSERT INTO platform_notifications (id,"userId","tenantId",type,title,body,"dedupeKey","batchId")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING RETURNING "userId") SELECT "userId" FROM inserted`,
        [randomUUID(), userId, input.tenantId ?? null, input.type, input.title, input.body, input.dedupeKey ?? null, input.batchId ?? null],
      )) as Array<{ userId: string }>;
      if (rows.length) created.push(userId);
    }

    return created;
  }

  async pushToUsers(created: string[], input: NotificationInput): Promise<void> {
    if (created.length && this.push.configured) {
      const devices = (await this.db.query('SELECT token FROM platform_device_tokens WHERE "userId" = ANY($1)', [created])) as Array<{ token: string }>;
      const stale = await this.push.send(
        devices.map((device) => device.token),
        { title: input.title, body: input.body, data: { type: input.type, tenantId: input.tenantId ?? '' } },
      );
      if (stale.length) await this.db.query('DELETE FROM platform_device_tokens WHERE token = ANY($1)', [stale]);
    }
  }

  /**
   * Everyone who looks after one wedding: the couple who own it, anyone
   * invited to it, and — for an organiser's client — the organiser's owners,
   * since they are the ones who pay for it.
   */
  async recipientsForTenant(tenantId: string): Promise<string[]> {
    const rows = (await this.db.query(
      `SELECT u.id FROM platform_users u WHERE u.active AND (
         u."tenantId" = $1
         OR u.id IN (SELECT "userId" FROM tenant_members WHERE "tenantId" = $1)
         OR (u.role = $2 AND u."organizationId" = (SELECT "organizationId" FROM tenants WHERE id = $1)))`,
      [tenantId, PlatformRole.OrganizerOwner],
    )) as Array<{ id: string }>;
    return rows.map((row) => row.id);
  }

  async notifyTenant(tenantId: string, input: Omit<NotificationInput, 'tenantId'>) {
    return this.notifyUsers(await this.recipientsForTenant(tenantId), { ...input, tenantId });
  }

  /** Every active platform super admin: the people who run the platform. */
  async notifySuperAdmins(input: NotificationInput) {
    const rows = (await this.db.query(
      'SELECT id FROM platform_users WHERE active AND role = $1',
      [PlatformRole.SuperAdmin],
    )) as Array<{ id: string }>;
    return this.notifyUsers(rows.map((row) => row.id), input);
  }

  // --- inbox -----------------------------------------------------------------

  async inbox(userId: string) {
    const items = await this.db.query(
      `SELECT id, "tenantId", type, title, body, "createdAt", "readAt" FROM platform_notifications
       WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 100`,
      [userId],
    );
    const [count] = (await this.db.query(
      'SELECT COUNT(*)::int AS unread FROM platform_notifications WHERE "userId" = $1 AND "readAt" IS NULL',
      [userId],
    )) as Array<{ unread: number }>;
    return { items, unread: count?.unread ?? 0 };
  }

  async markRead(userId: string, id: string) {
    const rows = (await this.db.query(
      `WITH updated AS (UPDATE platform_notifications SET "readAt" = COALESCE("readAt", now())
       WHERE id = $1 AND "userId" = $2 RETURNING id) SELECT id FROM updated`,
      [id, userId],
    )) as Array<{ id: string }>;
    if (!rows.length) throw new NotFoundException('Notification not found');
    return { ok: true };
  }

  async markAllRead(userId: string) {
    await this.db.query('UPDATE platform_notifications SET "readAt" = now() WHERE "userId" = $1 AND "readAt" IS NULL', [userId]);
    return { ok: true };
  }

  // --- devices ---------------------------------------------------------------

  /** A token moves with the phone: whoever signs in on it last receives its pushes. */
  async registerDevice(userId: string, token: string, platform: string) {
    await this.db.query(
      `INSERT INTO platform_device_tokens (token,"userId",platform,"updatedAt") VALUES ($1,$2,$3,now())
       ON CONFLICT (token) DO UPDATE SET "userId" = EXCLUDED."userId", platform = EXCLUDED.platform, "updatedAt" = now()`,
      [token, userId, platform],
    );
    return { ok: true };
  }

  /** Called on sign-out, so a shared phone stops receiving the last user's pushes. */
  async removeDevice(userId: string, token: string) {
    await this.db.query('DELETE FROM platform_device_tokens WHERE token = $1 AND "userId" = $2', [token, userId]);
    return { ok: true };
  }

  // --- super-admin announcements ---------------------------------------------

  private async audienceUsers(audience: Audience, target?: string): Promise<string[]> {
    const base = `SELECT id FROM platform_users WHERE active AND role <> '${PlatformRole.SuperAdmin}'`;
    let rows: Array<{ id: string }>;
    switch (audience) {
      case 'all':
        rows = await this.db.query(base);
        break;
      case 'couples':
        rows = await this.db.query(`${base} AND role IN ($1,$2)`, [PlatformRole.Owner, PlatformRole.Client]);
        break;
      case 'organizers':
        rows = await this.db.query(`${base} AND role IN ($1,$2)`, [PlatformRole.OrganizerOwner, PlatformRole.OrganizerStaff]);
        break;
      case 'email':
        if (!target) throw new BadRequestException('Enter the email address to send to');
        rows = await this.db.query(`${base} AND lower(email) = lower($1)`, [target.trim()]);
        if (!rows.length) throw new NotFoundException('No active account uses that email address');
        break;
      case 'wedding':
        if (!target) throw new BadRequestException('Choose the wedding to send to');
        return this.recipientsForTenant(target);
      default:
        throw new BadRequestException('Unknown audience');
    }
    return rows.map((row) => row.id);
  }

  async broadcast(sentByUserId: string, input: { title: string; body: string; audience: Audience; target?: string }) {
    const userIds = await this.audienceUsers(input.audience, input.target);
    if (!userIds.length) throw new BadRequestException('Nobody matches that audience yet');

    const batchId = randomUUID();
    const label = input.target ? `${input.audience}:${input.target}` : input.audience;
    const sent = await this.notifyUsers(userIds, {
      type: 'announcement',
      title: input.title.trim(),
      body: input.body.trim(),
      tenantId: input.audience === 'wedding' ? input.target : null,
      batchId,
    });
    await this.db.query(
      `INSERT INTO platform_notification_batches (id,title,body,audience,"recipientCount","sentByUserId")
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [batchId, input.title.trim(), input.body.trim(), label, sent, sentByUserId],
    );
    return { batchId, recipients: sent, pushConfigured: this.push.configured };
  }

  /** Announcements already sent, with how many of their recipients have opened them. */
  batches() {
    return this.db.query(
      `SELECT b.*, (SELECT COUNT(*)::int FROM platform_notifications n WHERE n."batchId" = b.id AND n."readAt" IS NOT NULL) AS "readCount"
       FROM platform_notification_batches b ORDER BY b."createdAt" DESC LIMIT 50`,
    );
  }
}
