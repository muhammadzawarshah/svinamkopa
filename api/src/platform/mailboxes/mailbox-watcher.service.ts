import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { NotificationsService } from '../notifications/notifications.service';
import { MailboxesService } from './mailboxes.service';

const DEFAULT_INTERVAL_SECONDS = 60;

/**
 * Watches every connected company mailbox for incoming email and tells the
 * platform super admins — and nobody else — when a new message or reply lands.
 *
 * It remembers the last INBOX UID it has seen per mailbox, so the first run
 * only records where each inbox stands: existing mail is never announced.
 * Each notification carries a dedupe key built from the mailbox, its UID
 * validity and the message UID, so several API processes (or a restart)
 * never announce the same email twice.
 *
 * Set MAILBOX_NOTIFY_INTERVAL_SECONDS=0 to turn the watcher off.
 */
@Injectable()
export class MailboxWatcherService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(MailboxWatcherService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  /** Mailboxes whose last check failed, so a broken one is logged once, not every minute. */
  private failing = new Set<string>();

  constructor(
    private readonly db: DataSource,
    private readonly config: ConfigService,
    private readonly mailboxes: MailboxesService,
    private readonly notifications: NotificationsService,
  ) {}

  async onApplicationBootstrap() {
    const seconds = Number(this.config.get('MAILBOX_NOTIFY_INTERVAL_SECONDS', DEFAULT_INTERVAL_SECONDS));
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    try {
      await this.db.query(`CREATE TABLE IF NOT EXISTS platform_mailbox_watch (
        "mailboxId" uuid PRIMARY KEY, validity varchar(32) NOT NULL, "lastUid" bigint NOT NULL,
        "checkedAt" timestamptz NOT NULL DEFAULT now())`);
    } catch (error) {
      this.logger.warn(`Could not create the mailbox watch table: ${String(error)}`);
      return;
    }
    const interval = Math.max(15, seconds) * 1000;
    const first = setTimeout(() => void this.sweep(), 10_000);
    first.unref();
    this.timer = setInterval(() => void this.sweep(), interval);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      const boxes = await this.mailboxes.watchable();
      for (const box of boxes) await this.check(box);
    } catch (error) {
      this.logger.warn(`Mailbox watch sweep failed: ${String(error)}`);
    } finally {
      this.running = false;
    }
  }

  private async check(box: { id: string; email: string }) {
    try {
      const [state] = (await this.db.query(
        'SELECT validity, "lastUid" FROM platform_mailbox_watch WHERE "mailboxId" = $1',
        [box.id],
      )) as Array<{ validity: string; lastUid: string }>;
      const result = await this.mailboxes.inboxSince(
        box.id,
        state?.validity ?? null,
        state ? Number(state.lastUid) : null,
      );

      for (const item of result.items) {
        const sender = item.fromAddress && item.fromName !== item.fromAddress
          ? `${item.fromName} <${item.fromAddress}>`
          : item.fromName;
        await this.notifications.notifySuperAdmins({
          type: 'mail_received',
          title: `${item.isReply ? 'New email reply' : 'New email'} to ${box.email}`,
          body: `${sender}: ${item.subject}`.slice(0, 500),
          dedupeKey: `mail-${box.id}-${result.validity}-${item.uid}`,
        });
      }

      await this.db.query(
        `INSERT INTO platform_mailbox_watch ("mailboxId", validity, "lastUid", "checkedAt") VALUES ($1,$2,$3,now())
         ON CONFLICT ("mailboxId") DO UPDATE SET validity = EXCLUDED.validity, "lastUid" = EXCLUDED."lastUid", "checkedAt" = now()`,
        [box.id, result.validity, result.lastUid],
      );
      if (this.failing.delete(box.id)) this.logger.log(`Mailbox ${box.email} is reachable again`);
    } catch (error) {
      if (!this.failing.has(box.id)) {
        this.failing.add(box.id);
        this.logger.warn(`Could not check ${box.email} for new mail: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }
}
