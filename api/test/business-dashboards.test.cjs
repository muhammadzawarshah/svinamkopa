require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { GUARDS_METADATA } = require('@nestjs/common/constants');
const { dashboardRange, paymentSummary, dailyTrend, groupAmounts } = require('../dist/platform/admin/business-dashboard.model');
const { BusinessDashboardController } = require('../dist/platform/admin/business-dashboard.controller');
const { PlatformBusinessGuard } = require('../dist/platform/auth/platform-business.guard');
// Super admin, or the one business role whose dashboard is asked for (see platform-business-roles.test.cjs).
test('all dashboards require the business-role guard', () => {
  assert.deepEqual(Reflect.getMetadata(GUARDS_METADATA, BusinessDashboardController), [PlatformBusinessGuard]);
});
test('date filters reject invalid dates, reversed, future and oversized ranges', () => {
  const now = new Date('2026-11-02T12:00:00Z');
  for (const [from, to] of [['2026-02-30','2026-03-01'], ['2026-11-02','2026-11-01'], ['2025-01-01','2026-11-02'], ['2026-11-03','2026-11-03'], [undefined,'bad']]) assert.throws(() => dashboardRange(from, to, now));
  const range = dashboardRange(undefined, undefined, now);
  assert.equal(range.from, '2026-10-04'); assert.equal(range.end.toISOString(), now.toISOString());
});
test('refunds and pending payments are not subtracted twice from receipts', () => {
  const totals = paymentSummary([{ status: 'paid', amount: 10000, commissionAmount: 1500 }, { status: 'refunded', amount: 5000, commissionAmount: 750 }, { status: 'pending', amount: 3000, commissionAmount: 400 }, { status: 'failed', amount: 2000, commissionAmount: 0 }]);
  assert.equal(totals.collected, 10000); assert.equal(totals.refunds, 5000); assert.equal(totals.commissions, 1500);
  assert.equal(totals.collected - totals.commissions, 8500); assert.equal(totals.pending, 3000); assert.equal(totals.failed, 1);
});
test('daily trends fill zero days, respect UTC and exclude out-of-range records', () => {
  assert.deepEqual(dailyTrend('2026-10-31', '2026-11-02', [{ date: '2026-10-31T23:30:00-02:00', value: 250 }, { date: '2026-11-01T04:00:00Z', value: 100 }, { date: '2026-11-03T00:00:00Z', value: 500 }]), [{ date: '2026-10-31', value: 0 }, { date: '2026-11-01', value: 350 }, { date: '2026-11-02', value: 0 }]);
});
test('product groups sum minor units and sort by revenue', () => {
  assert.deepEqual(groupAmounts([{ product: 'website', amount: 300 }, { product: 'complete', amount: 400 }, { product: 'website', amount: 200 }], 'product'), [{ label: 'website', count: 2, amount: 500 }, { label: 'complete', count: 1, amount: 400 }]);
});

const { BusinessDashboardService } = require('../dist/platform/admin/business-dashboard.service');
function database(responses) {
  const calls = [];
  return { calls, transaction: async (isolation, fn) => {
    assert.equal(isolation, 'REPEATABLE READ');
    return fn({ query: async (sql, parameters) => { calls.push({ sql, parameters }); if (!responses.length) throw new Error('Unexpected database query'); return responses.shift(); } });
  } };
}
const payment = (overrides = {}) => ({ id: 'payment', name: 'A wedding', status: 'paid', amount: 10000, currency: 'EUR', commissionAmount: 1500, product: 'complete', channel: 'Direct couples', provider: 'stripe', recordedAt: '2026-01-10T12:00:00Z', ...overrides });
test('sales totals include every order while recent transactions remain capped', async () => {
  const db = database([[{ currency: 'EUR' }, { currency: 'USD' }], Array.from({ length: 65 }, (_, i) => payment({ id: String(i) }))]);
  const report = await new BusinessDashboardService(db).report('sales', '2026-01-01', '2026-01-31', 'eur');
  assert.equal(report.metrics[0].value, 650000); assert.equal(report.metrics[1].value, 65);
  assert.equal(report.tables[1].rows.length, 50); assert.equal(report.trend.length, 31);
  assert.equal(report.trend.find(d => d.date === '2026-01-10').value, 650000);
  assert.deepEqual(db.calls[1].parameters.map(v => v instanceof Date ? v.toISOString() : v), ['2026-01-01T00:00:00.000Z', '2026-02-01T00:00:00.000Z', 'EUR']);
  assert.ok(db.calls[1].sql.includes('UNION ALL')); // Wedding and credit purchase streams are both included.
});
test('finance excludes refunded commissions and separates pending receipts', async () => {
  const db = database([[{ currency: 'EUR' }], [payment(), payment({ status: 'refunded', amount: 20000, commissionAmount: 3000 }), payment({ status: 'pending', amount: 5000 })]]);
  const report = await new BusinessDashboardService(db).report('finance', '2026-01-01', '2026-01-31');
  assert.deepEqual(report.metrics.map(m => m.value), [10000, 20000, 1500, 8500]);
  assert.equal(report.breakdown.find(b => b.label === 'Pending').value, 5000);
});
test('marketing conversion and read rate use distinct cohorts and weighted notification counts', async () => {
  const db = database([[{ currency: 'EUR' }], [
    { id: '1', channel: 'Direct couples', createdAt: '2026-01-10T12:00:00Z', converted: true },
    { id: '2', channel: 'Organiser weddings', createdAt: '2026-01-11T12:00:00Z', converted: false },
  ], [{ count: 3 }], [
    { title: 'First', audience: 'all', recipients: 10, reads: 8 },
    { title: 'Second', audience: 'couples', recipients: 90, reads: 2 },
  ]]);
  const report = await new BusinessDashboardService(db).report('marketing', '2026-01-01', '2026-01-31');
  assert.deepEqual(report.metrics.map(m => m.value), [2, 3, 50, 10]);
  assert.equal(report.trendFormat, 'number'); assert.equal(report.tables[0].rows[0][3], '100.0%');
});
test('empty reports have finite zero values and database failures never become fake zeros', async () => {
  const db = database([[], []]);
  const report = await new BusinessDashboardService(db).report('sales', '2026-01-01', '2026-01-31');
  assert.ok(report.metrics.every(m => m.value === 0));
  await assert.rejects(new BusinessDashboardService(database([])).report('sales', '2026-01-01', '2026-01-31'), /Unexpected database query/);
});
test('invalid dashboard names and malformed currency are rejected before reading data', async () => {
  const controller = new BusinessDashboardController({ report: () => { throw new Error('must not run'); } });
  assert.throws(() => controller.report('other'), /Dashboard not found/);
  const db = database([]);
  await assert.rejects(new BusinessDashboardService(db).report('finance', '2026-01-01', '2026-01-31', "EUR'"), /currency code/);
  assert.equal(db.calls.length, 0);
});
