import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';

@Injectable()
export class DeveloperService {
  constructor(private readonly db: DataSource, private readonly config: ConfigService) {}

  async overview() {
    const started = Date.now();
    let database: { status: 'connected' | 'unavailable'; latencyMs: number | null };
    try {
      await this.db.query('SELECT 1');
      database = { status: 'connected', latencyMs: Date.now() - started };
    } catch {
      database = { status: 'unavailable', latencyMs: null };
    }
    const configured = (key: string) => Boolean(this.config.get<string>(key)?.trim());
    const services = [
      { key: 'stripe', name: 'Stripe payments', configured: configured('STRIPE_SECRET_KEY') },
      { key: 'stripeWebhook', name: 'Stripe webhook', configured: configured('STRIPE_WEBHOOK_SECRET') },
      { key: 'paypal', name: 'PayPal payments', configured: configured('PAYPAL_CLIENT_ID') && configured('PAYPAL_CLIENT_SECRET') },
      { key: 'email', name: 'Email delivery', configured: ['RESEND_API_KEY','SENDGRID_API_KEY','SMTP_HOST'].some(configured) },
      { key: 'assistant', name: 'AI assistant', configured: configured('OPENROUTER_API_KEY') || configured('OPENAI_API_KEY') },
      { key: 'push', name: 'Push notifications', configured: configured('FIREBASE_SERVICE_ACCOUNT') },
    ];
    let metrics = null;
    let credits = null;
    let organizations = [];
    let activity = [];
    let monitoringAvailable = database.status === 'connected';
    if (monitoringAvailable) {
      try {
        const [counts, creditCounts, balances, signIns] = await Promise.all([
          this.db.query(`SELECT (SELECT COUNT(*)::int FROM platform_users) AS users,
            (SELECT COUNT(*)::int FROM tenants) AS weddings,
            (SELECT COUNT(*)::int FROM organizations) AS organizers,
            (SELECT COUNT(*)::int FROM platform_login_events WHERE success=false AND "createdAt">now()-interval '24 hours') AS "failedSignIns24h"`),
          this.db.query(`SELECT COALESCE(SUM(amount),0)::int AS balance,
            COALESCE(SUM(amount) FILTER (WHERE reason='purchase'),0)::int AS purchased,
            COALESCE(-SUM(amount) FILTER (WHERE reason='wedding'),0)::int AS used,
            (SELECT COUNT(*)::int FROM organizer_credit_purchases WHERE status='pending') AS "pendingPurchases",
            (SELECT COUNT(*)::int FROM organizer_packages WHERE active=true AND price IS NULL) AS "unpricedPackages"
            FROM organizer_credit_history`),
          this.db.query(`SELECT o.id,o.name,o.status,COALESCE(SUM(h.amount),0)::int AS balance
            FROM organizations o LEFT JOIN organizer_credit_history h ON h."organizationId"=o.id
            GROUP BY o.id,o.name,o.status ORDER BY o.name LIMIT 100`),
          this.db.query(`SELECT l.id,l.success,l."createdAt",u.role FROM platform_login_events l
            LEFT JOIN platform_users u ON u.id=l."userId" ORDER BY l."createdAt" DESC,l.id DESC LIMIT 20`),
        ]);
        metrics = counts[0]; credits = creditCounts[0]; organizations = balances; activity = signIns;
      } catch {
        // Return a useful API/database status even when a monitoring table is unavailable.
        monitoringAvailable = false;
      }
    }
    return {
      checkedAt: new Date().toISOString(), api: { status: 'online' }, database, monitoringAvailable,
      runtime: { environment: this.config.get<string>('NODE_ENV', 'development'), nodeVersion: process.version,
        uptimeSeconds: Math.floor(process.uptime()), memoryMb: Math.round(process.memoryUsage().rss / 1048576) },
      services, metrics, credits, organizations, activity,
    };
  }
}
