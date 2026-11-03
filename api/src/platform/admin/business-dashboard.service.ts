import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BusinessReport, DashboardKind, DashboardMetric, dashboardRange, dailyTrend, groupAmounts, paymentSummary, ReportPayment } from './business-dashboard.model';
@Injectable()
export class BusinessDashboardService {
  constructor(private readonly db: DataSource) {}
  async report(kind: DashboardKind, from?: string, to?: string, requestedCurrency?: string): Promise<BusinessReport> {
    const now = new Date(), range = dashboardRange(from, to, now);
    const currency = (requestedCurrency ?? 'EUR').toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) throw new BadRequestException('Choose a three-letter currency code.');
    return this.db.transaction('REPEATABLE READ', async manager => {
      const currencies: Array<{ currency: string }> = await manager.query(`SELECT DISTINCT upper(currency) AS currency FROM platform_payments
        UNION SELECT DISTINCT upper(currency) FROM organizer_credit_purchases ORDER BY currency`);
      const report: BusinessReport = { kind, generatedAt: now.toISOString(), from: range.from, to: range.to, currency,
        currencies: [...new Set(['EUR', currency, ...currencies.map(c => c.currency)])].sort(), metrics: [], trend: [], trendLabel: '',
        trendFormat: 'money', breakdown: [], breakdownLabel: '', tables: [], notes: [] };
      const metric = (label: string, value: number, format: DashboardMetric['format'], hint: string) => report.metrics.push({ label, value, format, hint });
      const money = (value: number) => `${currency} ${(value / 100).toFixed(2)}`;
      if (kind === 'marketing') {
        const cohort: Array<{ id: string; channel: string; createdAt: Date; converted: boolean }> = await manager.query(`SELECT t.id, t."createdAt",
          CASE WHEN t."organizationId" IS NULL THEN 'Direct couples' ELSE 'Organiser weddings' END AS channel,
          EXISTS(SELECT 1 FROM platform_payments p WHERE p."tenantId" = t.id AND p.status = 'paid' AND COALESCE(p."paidAt", p."createdAt") < $3) AS converted
          FROM tenants t WHERE t."createdAt" >= $1 AND t."createdAt" < $2`, [range.start, range.end, now]);
        const [organizers] = await manager.query(`SELECT count(*)::int AS count FROM organizations WHERE "createdAt" >= $1 AND "createdAt" < $2`, [range.start, range.end]);
        const campaigns: Array<{ title: string; audience: string; recipients: number; reads: number; createdAt: Date }> = await manager.query(`SELECT b.title, b.audience,
          (SELECT count(*)::int FROM platform_notifications n WHERE n."batchId" = b.id) AS recipients,
          (SELECT count(*)::int FROM platform_notifications n WHERE n."batchId" = b.id AND n."readAt" IS NOT NULL) AS reads, b."createdAt"
          FROM platform_notification_batches b WHERE b."createdAt" >= $1 AND b."createdAt" < $2 ORDER BY b."createdAt" DESC`, [range.start, range.end]);
        const converted = cohort.filter(t => t.converted).length;
        const recipients = campaigns.reduce((n, c) => n + c.recipients, 0), reads = campaigns.reduce((n, c) => n + c.reads, 0);
        metric('New wedding workspaces', cohort.length, 'number', 'Created in the selected period');
        metric('New organiser businesses', organizers.count, 'number', 'Businesses created in the selected period');
        metric('Cohort conversion', cohort.length ? converted / cohort.length * 100 : 0, 'percent', `${converted} of ${cohort.length} new weddings have a currently paid package transaction`);
        metric('Announcement read rate', recipients ? reads / recipients * 100 : 0, 'percent', `${reads} reads across ${recipients} recipient notifications`);
        report.trend = dailyTrend(range.from, range.to, cohort.map(t => ({ date: t.createdAt, value: 1 })));
        report.trendLabel = 'Wedding workspace acquisition'; report.trendFormat = 'number'; report.breakdownLabel = 'Acquisition by relationship';
        report.breakdown = ['Direct couples', 'Organiser weddings'].map(label => ({ label, value: cohort.filter(t => t.channel === label).length }));
        report.tables = [
          { title: 'Acquisition cohorts', columns: ['Relationship', 'New weddings', 'Converted', 'Conversion'], rows: report.breakdown.map(b => {
            const count = cohort.filter(t => t.channel === b.label && t.converted).length;
            return [b.label, b.value, count, `${b.value ? (count / b.value * 100).toFixed(1) : '0.0'}%`];
          }) },
          { title: 'Recent announcements (latest 50)', columns: ['Announcement', 'Audience', 'Recipients', 'Reads', 'Read rate'], rows: campaigns.slice(0, 50).map(c => [c.title, c.audience, c.recipients, c.reads, `${c.recipients ? (c.reads / c.recipients * 100).toFixed(1) : '0.0'}%`]) },
        ];
        report.notes = ['Acquisition counts wedding workspaces, including organiser-created weddings; these are not visitor or individual-user counts.',
          'Conversion follows weddings created in this period through the report refresh time, in any currency. Refunded purchases are excluded. This is not trial conversion.',
          'Announcements measure in-app recipient notifications and current read state, not email opens. Multiple announcements may reach the same person.',
          'Traffic sources, advertising spend, CAC and ROAS are unavailable because the project does not record those inputs.'];
        return report;
      }
      // Refund timestamps are not stored: report purchase cohorts, never pretend this is a cash-flow ledger.
      const payments: ReportPayment[] = await manager.query(`SELECT p.id, COALESCE(t.name, 'Deleted wedding') AS name,
        p.status, p.amount, upper(p.currency) AS currency, p."commissionAmount", p."planKey" AS product,
        CASE WHEN p."organizationId" IS NULL THEN 'Direct couples' ELSE 'Organiser weddings' END AS channel,
        p.provider, COALESCE(p."paidAt", p."createdAt") AS "recordedAt"
        FROM platform_payments p LEFT JOIN tenants t ON t.id = p."tenantId"
        WHERE upper(p.currency) = $3 AND COALESCE(p."paidAt", p."createdAt") >= $1 AND COALESCE(p."paidAt", p."createdAt") < $2
        UNION ALL SELECT c.id, COALESCE(o.name, 'Organiser credits'), c.status, c.amount, upper(c.currency), 0,
        c."packageName" || ' credits', 'Organiser credits', 'stripe', c."createdAt"
        FROM organizer_credit_purchases c LEFT JOIN organizations o ON o.id = c."organizationId"
        WHERE upper(c.currency) = $3 AND c."createdAt" >= $1 AND c."createdAt" < $2 ORDER BY "recordedAt" DESC`, [range.start, range.end, currency]);
      const totals = paymentSummary(payments);
      if (kind === 'sales') {
        metric('Confirmed sales', totals.collected, 'money', 'Payments currently marked paid');
        metric('Successful orders', totals.paid.length, 'number', 'Wedding packages and organiser credit purchases');
        metric('Average order value', totals.paid.length ? Math.round(totals.collected / totals.paid.length) : 0, 'money', 'Confirmed sales divided by successful orders');
        metric('Checkout success', payments.length ? totals.paid.length / payments.length * 100 : 0, 'percent', 'Paid orders divided by all orders in this purchase-date cohort');
        report.breakdownLabel = 'Confirmed sales by product';
        report.breakdown = groupAmounts(totals.paid, 'product').map(p => ({ label: p.label, value: p.amount }));
        report.tables.push({ title: 'Sales relationships', columns: ['Relationship', 'Orders', 'Confirmed sales'], rows: groupAmounts(totals.paid, 'channel').map(g => [g.label, g.count, money(g.amount)]) });
      } else {
        metric('Retained receipts', totals.collected, 'money', 'Currently paid transactions; excludes refunded purchases');
        metric('Refunded purchases', totals.refunds, 'money', 'Original purchase amount of transactions now marked refunded');
        metric('Organiser commissions', totals.commissions, 'money', 'Snapshotted commissions on currently paid wedding packages');
        metric('After commissions', totals.collected - totals.commissions, 'money', 'Retained receipts less commissions; before provider fees, taxes and expenses');
        report.breakdownLabel = 'Purchase amounts by current status';
        report.breakdown = [{ label: 'Paid', value: totals.collected }, { label: 'Refunded', value: totals.refunds }, { label: 'Pending', value: totals.pending }];
        report.tables.push({ title: 'Provider reconciliation', columns: ['Provider', 'Paid orders', 'Retained receipts', 'Commission', 'After commissions'], rows: [...new Set(payments.map(p => p.provider))].map(provider => {
          const t = paymentSummary(payments.filter(p => p.provider === provider));
          return [provider, t.paid.length, money(t.collected), money(t.commissions), money(t.collected - t.commissions)];
        }) });
      }
      report.trendLabel = 'Currently paid purchases by day';
      report.trend = dailyTrend(range.from, range.to, totals.paid.map(p => ({ date: p.recordedAt, value: p.amount })));
      report.tables.push({ title: 'Recent transactions (latest 50)', columns: ['Account', 'Product', 'Provider', 'Status', 'Amount', 'Purchase date (UTC)'], rows: payments.slice(0, 50).map(p => [p.name, p.product, p.provider, p.status, money(p.amount), new Date(p.recordedAt).toISOString().slice(0, 10)]) });
      report.notes = ['All monetary values use the selected currency; no exchange-rate conversion or mixing of currencies is applied.',
        'Wedding purchases use payment confirmation time where available, otherwise checkout creation time. Credit purchases use creation time because confirmation timestamps are not stored.',
        'These are purchase-date cohorts with current payment status. Refunds are attributed to the original purchase, not the refund date; historical totals may change after refunds.',
        `Pending amount: ${money(totals.pending)}. Failed checkouts: ${totals.failed}. Pending and failed checkouts are not receipts.`,
        'After commissions is not profit or a payout balance. Provider fees, taxes, operating expenses and commission settlement are not recorded here.'];
      return report;
    });
  }
}
