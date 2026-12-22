require('reflect-metadata');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { DataSource } = require('typeorm');
const { ConfigService } = require('@nestjs/config');
const { ensurePartnerSchema } = require('../dist/platform/partners/schema');
const { PartnerCreditsService, INITIAL_WEDDING_CREDITS: I } = require('../dist/platform/partners/partner-credits.service');
const { PartnerDiscountsService } = require('../dist/platform/partners/partner-discounts.service');
const { OrganizerPackagesService } = require('../dist/platform/partners/organizer-packages.service');

let bootstrap, db, credits, discounts, service;
const schema = 'organizer_subs_test_' + randomUUID().replaceAll('-', '');
const sessions = new Map();
const invoices = new Map();
const calls = { checkouts: [], draftDiscounts: [], cancelled: [], coupons: [] };
const stripe = {
  configured: true,
  async createSubscriptionCheckout(input) {
    const id = 'cs_' + randomUUID();
    sessions.set(id, { id, reference: input.reference, status: 'open', subscription: null, invoice: null });
    calls.checkouts.push(input);
    return { id, url: 'https://checkout.example.invalid/' + id };
  },
  async retrieveSubscriptionSession(id) { return sessions.get(id); },
  async retrieveInvoice(id) { return invoices.get(id); },
  async ensurePercentCoupon(rate) { return `partner_${rate}bp`; },
  async ensureAmountCoupon(id, amountOff, currency) { calls.coupons.push({ id, amountOff, currency }); return id; },
  async discountDraftInvoice(invoiceId, couponId) { calls.draftDiscounts.push({ invoiceId, couponId }); },
  async cancelSubscriptionAtPeriodEnd(id, cancel = true) { calls.cancelled.push({ id, cancel }); return { id, cancel_at_period_end: cancel, current_period_end: Math.floor(Date.now() / 1000) + 86400 * 30 }; },
  async cancelSubscriptionNow(id) { calls.cancelled.push({ id, now: true }); },
  verifyWebhook(raw, sig) { return sig === 'verified' ? JSON.parse(raw.toString()) : null; },
};
const hook = (type, object) => Buffer.from(JSON.stringify({ type, data: { object } }));
function invoice(subscriptionId, extra = {}) {
  const inv = { id: 'in_' + randomUUID(), status: 'paid', billing_reason: 'subscription_cycle', subtotal: 3900, amount_paid: 3900, currency: 'eur',
    payment_intent: 'pi_' + randomUUID(), parent: { subscription_details: { subscription: subscriptionId, metadata: {} } },
    lines: { data: [{ period: { end: Math.floor(Date.now() / 1000) + 86400 * 30 } }] }, ...extra };
  invoices.set(inv.id, inv);
  return inv;
}
async function owner() {
  const organizationId = randomUUID();
  await db.query("INSERT INTO organizations (id,status) VALUES ($1,'active')", [organizationId]);
  return { id: randomUUID(), role: 'organizer_owner', organizationId, email: 'planner@example.invalid' };
}
async function pack(key = 'starter') { const p = (await service.list(true)).find(row => row.key === key); return service.update(p.id, { price: 3900, credits: 10, active: true }); }
/** Starts a checkout and marks it completed at Stripe with a paid first invoice. */
async function subscribed(user, key) {
  const p = await pack(key);
  const order = await service.checkout(user, p.id);
  const [row] = await db.query('SELECT * FROM organizer_subscriptions WHERE id=$1', [order.subscriptionId]);
  const sub = 'sub_' + randomUUID();
  const first = invoice(sub, { billing_reason: 'subscription_create' });
  Object.assign(sessions.get(row.providerRef), { status: 'complete', subscription: sub, invoice: first.id });
  return { row, sub, first };
}
const balance = async user => (await credits.summary(user.organizationId)).balance;

before(async () => {
  const url = process.env.TEST_DATABASE_URL;
  assert.ok(url, 'Set TEST_DATABASE_URL');
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname));
  bootstrap = await new DataSource({ type: 'postgres', url }).initialize();
  await bootstrap.query(`CREATE SCHEMA "${schema}"`);
  db = await new DataSource({ type: 'postgres', url, extra: { options: `-c search_path=${schema},public` } }).initialize();
  await db.query("CREATE FUNCTION uuid_generate_v4() RETURNS uuid LANGUAGE SQL AS 'SELECT gen_random_uuid()'");
  await db.query('CREATE TABLE organizations (id uuid PRIMARY KEY,status varchar NOT NULL)');
  await db.query('CREATE TABLE tenants (id uuid PRIMARY KEY,"organizationId" uuid)');
  await db.query('CREATE TABLE platform_payments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),"tenantId" uuid,"organizationId" uuid,status varchar,amount integer,currency varchar DEFAULT \'EUR\',"paidAt" timestamptz,"createdAt" timestamptz DEFAULT now())');
  await ensurePartnerSchema(db);
  credits = new PartnerCreditsService(db);
  discounts = new PartnerDiscountsService(db);
  service = new OrganizerPackagesService(db, new ConfigService({ APP_URL: 'http://localhost:3000' }), stripe, credits, discounts);
});
after(async () => {
  if (db?.isInitialized) await db.destroy();
  if (bootstrap?.isInitialized) { await bootstrap.query(`DROP SCHEMA "${schema}" CASCADE`); await bootstrap.destroy(); }
});

test('three organiser packages default to EUR 5, 15 and 30; reseeding preserves edits', async () => {
  const packs = await service.list();
  assert.deepEqual(packs.map(p => p.credits), [10, 25, 50]);
  assert.deepEqual(packs.map(p => p.price), [500, 1500, 3000]);
  assert.deepEqual(packs.map(p => p.yearlyPrice), [5000, 15000, 30000], 'yearly starts at ten months');
  assert.deepEqual(packs.map(p => p.unlimited), [false, true, true]);
  assert.deepEqual(packs.map(p => p.referralPercent), [0, 0, 20]);
  await service.update(packs[0].id, { price: 3900, credits: 12 });
  await service.update(packs[2].id, { referralPercent: 25 });
  await ensurePartnerSchema(db);
  assert.equal((await service.list())[0].credits, 12);
  assert.equal((await service.list())[2].referralPercent, 25, 'reseeding keeps the admin\'s referral share');
  await service.update(packs[2].id, { referralPercent: 20 });
});

test('yearly plan bills once a year at the yearly price and adds twelve months of credits', async () => {
  const user = await owner(), p = await pack();
  await service.update(p.id, { yearlyPrice: 39000 });
  const order = await service.checkout(user, p.id, 'yearly');
  assert.equal(calls.checkouts.at(-1).interval, 'year');
  assert.equal(calls.checkouts.at(-1).amount, 39000);
  const [row] = await db.query('SELECT * FROM organizer_subscriptions WHERE id=$1', [order.subscriptionId]);
  const sub = 'sub_' + randomUUID(), first = invoice(sub, { billing_reason: 'subscription_create', subtotal: 39000, amount_paid: 39000 });
  Object.assign(sessions.get(row.providerRef), { status: 'complete', subscription: sub, invoice: first.id });
  await service.confirm(user, row.id);
  assert.equal(await balance(user), I + 120);
  assert.equal((await service.mySubscription(user)).current.cycle, 'yearly');
  await service.update(p.id, { yearlyPrice: null });
  await assert.rejects(service.checkout(await owner(), p.id, 'yearly'), /Yearly billing is not available/);
  assert.equal(calls.checkouts.at(-1).interval, 'year');
  await service.update(p.id, { yearlyPrice: 39000 });
});

test('unlimited plans (Studio) add no credits and let the organiser create weddings beyond the balance', async () => {
  const user = await owner(), { row, first } = await subscribed(user, 'studio');
  await service.confirm(user, row.id);
  await service.handleWebhook(hook('invoice.paid', first), 'verified');
  const summary = await credits.summary(user.organizationId);
  assert.equal(summary.balance, I);
  assert.equal(summary.unlimited, true);
  assert.equal((await service.mySubscription(user)).current.unlimited, true);
  for (let i = 0; i < I + 3; i++) {
    await credits.createWedding(user.organizationId, async manager => {
      const tenantId = randomUUID();
      await manager.query('INSERT INTO tenants (id,"organizationId") VALUES ($1,$2)', [tenantId, user.organizationId]);
      return { tenantId, result: tenantId };
    });
  }
  assert.equal(await balance(user), I, 'weddings on an unlimited plan spend no credits');
  assert.equal((await credits.summary(user.organizationId)).weddings, I + 3, 'unlimited weddings are still counted');
  const listed = await service.purchases(user);
  assert.equal(listed.find(row => row.kind === 'subscription').unlimited, true);
  // A refunded unlimited month has no credits to take back.
  await service.handleWebhook(hook('charge.refunded', { id: 'ch_u', refunded: true, payment_intent: first.payment_intent }), 'verified');
  assert.equal(await balance(user), I);
});

test('Agency referral share comes off the next monthly fee once, capped at the fee', async () => {
  const user = await owner(), { row, sub } = await subscribed(user, 'agency');
  await service.confirm(user, row.id);
  const couple = async (amount, paidAt = new Date()) => {
    const tenantId = randomUUID();
    await db.query('INSERT INTO tenants (id,"organizationId") VALUES ($1,$2)', [tenantId, user.organizationId]);
    await db.query(`INSERT INTO platform_payments ("tenantId","organizationId",status,amount,"paidAt") VALUES ($1,$2,'paid',$3,$4)`, [tenantId, user.organizationId, amount, paidAt]);
  };
  await couple(1000); await couple(2000); await couple(5000, new Date(Date.now() - 86400000 * 400)); // before the plan: not counted
  assert.equal((await service.mySubscription(user)).referral.pending, 600);
  const draft = invoice(sub, { status: 'draft' });
  await service.handleWebhook(hook('invoice.created', draft), 'verified');
  await service.handleWebhook(hook('invoice.created', draft), 'verified');
  assert.deepEqual(calls.coupons.at(-1), { id: `partner_inv_${draft.id}`, amountOff: 600, currency: 'eur' });
  assert.equal(calls.draftDiscounts.filter(d => d.invoiceId === draft.id).length, 1);
  await service.handleWebhook(hook('invoice.paid', { ...draft, status: 'paid', amount_paid: 3300 }), 'verified');
  const plan = await service.mySubscription(user);
  assert.equal(plan.referral.pending, 0);
  assert.equal(plan.referral.earned, 600);
  assert.equal(plan.invoices[0].referralCredit, 600);
  assert.equal(plan.invoices[0].discountPercent, 0);
  // More than the fee: the invoice drops to zero and the rest is not carried over.
  await couple(30000);
  const next = invoice(sub, { status: 'draft' });
  await service.handleWebhook(hook('invoice.created', next), 'verified');
  assert.equal(calls.coupons.at(-1).amountOff, 3900);
  assert.equal((await service.mySubscription(user)).referral.pending, 0);
});

test('checkout opens a monthly subscription; an unfinished checkout adds nothing', async () => {
  const user = await owner(), p = await pack();
  const order = await service.checkout(user, p.id);
  assert.match(order.redirectUrl, /^https:/);
  assert.equal(order.purchaseId, order.subscriptionId);
  const result = await service.confirm(user, order.purchaseId);
  assert.equal(result.status, 'pending');
  assert.equal(result.balance, I);
  await assert.rejects(service.confirm(user, randomUUID()), /not found/);
});

test('first month is granted exactly once across return page and duplicate webhooks', async () => {
  const user = await owner(), { row, sub, first } = await subscribed(user);
  const done = hook('checkout.session.completed', { id: row.providerRef, metadata: { kind: 'organizer_subscription' }, subscription: sub, invoice: first.id });
  await Promise.all([service.confirm(user, row.id), service.confirm(user, row.id), service.handleWebhook(done, 'verified'),
    service.handleWebhook(hook('invoice.paid', first), 'verified'), service.handleWebhook(hook('invoice.paid', first), 'verified')]);
  assert.equal(await balance(user), I + 10);
  const plan = await service.mySubscription(user);
  assert.equal(plan.current.status, 'active');
  assert.equal(plan.invoices.length, 1);
  assert.equal((await service.purchases(user))[0].status, 'paid');
});

test('each paid renewal adds that month of credits; a second plan is refused', async () => {
  const user = await owner(), { row, sub } = await subscribed(user);
  await service.confirm(user, row.id);
  const renewal = invoice(sub);
  await service.handleWebhook(hook('invoice.paid', renewal), 'verified');
  await service.handleWebhook(hook('invoice.paid', renewal), 'verified');
  assert.equal(await balance(user), I + 20);
  await assert.rejects(service.checkout(user, row.packageId), /already have an active monthly plan/);
});

test('failed renewal marks past due; the next paid invoice restores it', async () => {
  const user = await owner(), { row, sub } = await subscribed(user);
  await service.confirm(user, row.id);
  await service.handleWebhook(hook('invoice.payment_failed', invoice(sub, { status: 'open' })), 'verified');
  assert.equal((await service.mySubscription(user)).current.status, 'past_due');
  await service.handleWebhook(hook('invoice.paid', invoice(sub)), 'verified');
  assert.equal((await service.mySubscription(user)).current.status, 'active');
});

test('organiser tier discount applies at checkout and on renewal drafts', async () => {
  await discounts.updateSettings({ coupleDiscountPercent: 10, tiers: [{ minPaidWeddings: 2, discountPercent: 15 }, { minPaidWeddings: 5, discountPercent: 30 }] });
  const user = await owner();
  for (let i = 0; i < 3; i++) {
    const tenantId = randomUUID();
    await db.query('INSERT INTO tenants (id,"organizationId") VALUES ($1,$2)', [tenantId, user.organizationId]);
    await db.query("INSERT INTO platform_payments (\"tenantId\",\"organizationId\",status,amount) VALUES ($1,$2,'paid',1000)", [tenantId, user.organizationId]);
  }
  const summary = await discounts.organizerDiscount(user.organizationId);
  assert.equal(summary.paidWeddings, 3);
  assert.equal(summary.percent, 15);
  assert.deepEqual(summary.next, { minPaidWeddings: 5, discountPercent: 30, remaining: 2 });
  const { row, sub } = await subscribed(user);
  assert.equal(calls.checkouts.at(-1).couponId, 'partner_1500bp');
  await service.confirm(user, row.id);
  const draft = invoice(sub, { status: 'draft' });
  await service.handleWebhook(hook('invoice.created', draft), 'verified');
  assert.deepEqual(calls.draftDiscounts.at(-1), { invoiceId: draft.id, couponId: 'partner_1500bp' });
  await discounts.updateSettings({ coupleDiscountPercent: 0, tiers: [] });
});

test('couple discount uses the organiser override, else the default, and never applies to direct couples', async () => {
  await discounts.updateSettings({ coupleDiscountPercent: 10, tiers: [] });
  const user = await owner(), tenantId = randomUUID(), direct = randomUUID();
  await db.query('INSERT INTO tenants (id,"organizationId") VALUES ($1,$2),($3,NULL)', [tenantId, user.organizationId, direct]);
  assert.equal((await discounts.coupleDiscountRate(tenantId)).rate, 1000);
  assert.equal((await discounts.coupleDiscountRate(direct)).rate, 0);
  await discounts.setOrganizationCoupleDiscount(user.organizationId, 25);
  assert.equal((await discounts.coupleDiscountRate(tenantId)).rate, 2500);
  await discounts.setOrganizationCoupleDiscount(user.organizationId, null);
  assert.equal((await discounts.coupleDiscountRate(tenantId)).rate, 1000);
  await assert.rejects(discounts.updateSettings({ coupleDiscountPercent: 5, tiers: [{ minPaidWeddings: 2, discountPercent: 5 }, { minPaidWeddings: 2, discountPercent: 9 }] }), /same number/);
  await discounts.updateSettings({ coupleDiscountPercent: 0, tiers: [] });
});

test('cancel stops renewal at period end; deletion ends it and allows a new plan', async () => {
  const user = await owner(), { row, sub } = await subscribed(user);
  await service.confirm(user, row.id);
  const plan = await service.cancel(user);
  assert.equal(plan.current.cancelAtPeriodEnd, true);
  assert.deepEqual(calls.cancelled.at(-1), { id: sub, cancel: true });
  await service.handleWebhook(hook('customer.subscription.deleted', { id: sub, status: 'canceled' }), 'verified');
  assert.equal((await service.mySubscription(user)).current.status, 'cancelled');
  assert.equal(await balance(user), I + 10, 'credits already granted stay usable');
  const again = await service.checkout(user, row.packageId);
  assert.ok(again.subscriptionId);
});

test('a refunded month takes its credits back once, even after suspension', async () => {
  const user = await owner(), { row, first } = await subscribed(user);
  await service.confirm(user, row.id);
  await db.query("UPDATE organizations SET status='suspended' WHERE id=$1", [user.organizationId]);
  const raw = hook('charge.refunded', { id: 'ch_test', refunded: true, payment_intent: first.payment_intent });
  await Promise.all([service.handleWebhook(raw, 'verified'), service.handleWebhook(raw, 'verified')]);
  const [sum] = await db.query('SELECT SUM(amount)::int AS balance FROM organizer_credit_history WHERE "organizationId"=$1', [user.organizationId]);
  assert.equal(sum.balance, I);
});

test('only organiser owners can subscribe, read or confirm', async () => {
  const user = await owner(), other = await owner(), { row } = await subscribed(user);
  await assert.rejects(service.confirm(other, row.id), /not found/);
  for (const role of ['owner', 'client', 'organizer_staff', 'platform_support']) {
    await assert.rejects(service.checkout({ ...user, role }, row.packageId), /Only organizer/);
    await assert.rejects(service.purchases({ ...user, role }), /Only organizer/);
  }
});

test('unset prices, inactive packs and suspended organizations cannot subscribe', async () => {
  const user = await owner(), p = await pack();
  await service.update(p.id, { price: null });
  await assert.rejects(service.checkout(user, p.id), /not been set/);
  await service.update(p.id, { price: 3900, active: false });
  await assert.rejects(service.checkout(user, p.id), /not available/);
  await service.update(p.id, { active: true });
  await db.query("UPDATE organizations SET status='suspended' WHERE id=$1", [user.organizationId]);
  await assert.rejects(service.checkout(user, p.id), /suspended/);
});

test('bad signatures fail; unrelated couple payments keep their existing flow', async () => {
  await assert.rejects(service.handleWebhook(Buffer.from('{}'), 'invalid'), /signature/);
  assert.equal(await service.handleWebhook(hook('checkout.session.completed', { id: 'cs_couple' }), 'verified'), false);
  assert.equal(await service.handleWebhook(hook('invoice.paid', { id: 'in_other', status: 'paid' }), 'verified'), false);
});
