import { BadRequestException } from '@nestjs/common';
export type DashboardKind = 'sales' | 'marketing' | 'finance';
export type DashboardMetric = { label: string; value: number; format: 'number' | 'money' | 'percent'; hint: string };
export type BusinessReport = {
  kind: DashboardKind; generatedAt: string; from: string; to: string; currency: string; currencies: string[];
  metrics: DashboardMetric[]; trend: Array<{ date: string; value: number }>; trendLabel: string;
  trendFormat: 'number' | 'money'; breakdown: Array<{ label: string; value: number }>; breakdownLabel: string;
  tables: Array<{ title: string; columns: string[]; rows: Array<Array<string | number>> }>; notes: string[];
};
export type ReportPayment = {
  id: string; name: string; status: string; amount: number; currency: string; commissionAmount: number;
  product: string; channel: string; provider: string; recordedAt: Date | string;
};
export function dashboardRange(from?: string, to?: string, now = new Date()) {
  const parse = (day: string) => {
    const ms = Date.parse(day + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== day)
      throw new BadRequestException('Choose valid start and end dates.');
    return ms;
  };
  const endDay = to ?? now.toISOString().slice(0, 10);
  const last = parse(endDay);
  const startDay = from ?? new Date(last - 29 * 86400000).toISOString().slice(0, 10);
  const start = parse(startDay);
  if (last < start || last - start > 365 * 86400000 || last > parse(now.toISOString().slice(0, 10)))
    throw new BadRequestException('Choose a range of up to 366 days ending today or earlier.');
  return { from: startDay, to: endDay, start: new Date(start), end: new Date(Math.min(last + 86400000, now.getTime())) };
}
export function paymentSummary(payments: ReportPayment[]) {
  const paid = payments.filter(p => p.status === 'paid'), refunded = payments.filter(p => p.status === 'refunded');
  const sum = (rows: ReportPayment[], key: 'amount' | 'commissionAmount' = 'amount') => rows.reduce((a, p) => a + Number(p[key] ?? 0), 0);
  return { paid, refunded, collected: sum(paid), refunds: sum(refunded), commissions: sum(paid, 'commissionAmount'),
    pending: sum(payments.filter(p => p.status === 'pending')), failed: payments.filter(p => p.status === 'failed').length };
}
export function dailyTrend(from: string, to: string, entries: Array<{ date: Date | string; value: number }>) {
  const days = new Map<string, number>();
  for (let ms = Date.parse(from + 'T00:00:00Z'); ms <= Date.parse(to + 'T00:00:00Z'); ms += 86400000)
    days.set(new Date(ms).toISOString().slice(0, 10), 0);
  for (const row of entries) {
    const key = new Date(row.date).toISOString().slice(0, 10);
    if (days.has(key)) days.set(key, days.get(key)! + Number(row.value));
  }
  return [...days].map(([date, value]) => ({ date, value }));
}
export function groupAmounts(rows: ReportPayment[], key: 'product' | 'channel' | 'provider') {
  const groups = new Map<string, { count: number; amount: number }>();
  for (const row of rows) {
    const group = groups.get(row[key]) ?? { count: 0, amount: 0 };
    group.count++; group.amount += Number(row.amount); groups.set(row[key], group);
  }
  return [...groups].sort((a, b) => b[1].amount - a[1].amount).map(([label, values]) => ({ label, ...values }));
}
