require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { JwtService } = require('@nestjs/jwt');
const { PlatformAuthGuard, PLATFORM_TOKEN_TYPE } = require('../dist/platform/auth/platform-auth.guard');
const { PlatformAuthService } = require('../dist/platform/auth/platform-auth.service');
const { PlatformRole, SubscriptionStatus, PlanKey, BillingCycle, TRIAL_DAYS } = require('../dist/platform/platform.enums');

const jwt = new JwtService({ secret: 'dashboard-trial-unit-test-secret' });

function makeContext(token, url, method = 'GET') {
  const req = {
    headers: { authorization: `Bearer ${token}` },
    originalUrl: url,
    url,
    method,
  };
  return {
    req,
    ctx: { switchToHttp: () => ({ getRequest: () => req }) },
  };
}

test('PlatformAuthGuard allows active organizer trial, blocks expired trial on dashboard APIs, and still allows package APIs', async () => {
  const orgUser = {
    id: 'user-org-1',
    email: 'org@example.test',
    role: PlatformRole.OrganizerOwner,
    tenantId: null,
    organizationId: 'org-1',
    active: true,
    tokenVersion: 0,
  };
  const token = await jwt.signAsync({
    sub: orgUser.id,
    id: orgUser.id,
    email: orgUser.email,
    role: orgUser.role,
    organizationId: orgUser.organizationId,
    tokenVersion: 0,
    typ: PLATFORM_TOKEN_TYPE,
  });

  let trialExpiresAt = new Date(Date.now() + 2 * 86_400_000).toISOString();
  let hasPaidOrgSub = false;

  const usersRepo = {
    findOne: async () => orgUser,
    manager: {
      query: async (sql) => {
        if (sql.includes('FROM organizations')) return [{ trialExpiresAt }];
        if (sql.includes('FROM organizer_subscriptions')) return hasPaidOrgSub ? [{ '?column?': 1 }] : [];
        return [];
      },
    },
  };
  const guard = new PlatformAuthGuard(jwt, usersRepo);

  // Active 2-day trial -> dashboard API allowed
  assert.equal(await guard.canActivate(makeContext(token, '/api/platform/org/weddings').ctx), true);

  // Expired trial, no paid package -> dashboard API blocked
  trialExpiresAt = new Date(Date.now() - 60_000).toISOString();
  await assert.rejects(
    () => guard.canActivate(makeContext(token, '/api/platform/org/weddings').ctx),
    /2-day free trial has ended/,
  );

  // Expired trial -> auth/me, partner summary, and organizer-packages checkout still allowed so they can buy a package
  assert.equal(await guard.canActivate(makeContext(token, '/api/platform/auth/me').ctx), true);
  assert.equal(await guard.canActivate(makeContext(token, '/api/platform/org/partner').ctx), true);
  assert.equal(await guard.canActivate(makeContext(token, '/api/organizer-packages/checkout', 'POST').ctx), true);

  // Paid package active -> dashboard API unlocked again
  hasPaidOrgSub = true;
  assert.equal(await guard.canActivate(makeContext(token, '/api/platform/org/weddings').ctx), true);
});

test('PlatformAuthGuard blocks expired couple trial on dashboard APIs while allowing billing/plans', async () => {
  const coupleUser = {
    id: 'user-couple-1',
    email: 'couple@example.test',
    role: PlatformRole.Owner,
    tenantId: 'tenant-1',
    organizationId: null,
    active: true,
    tokenVersion: 0,
  };
  const token = await jwt.signAsync({
    sub: coupleUser.id,
    id: coupleUser.id,
    email: coupleUser.email,
    role: coupleUser.role,
    tenantId: coupleUser.tenantId,
    tokenVersion: 0,
    typ: PLATFORM_TOKEN_TYPE,
  });

  let usableSub = true;
  const usersRepo = {
    findOne: async () => coupleUser,
    manager: {
      query: async (sql) => {
        if (sql.includes('FROM tenants')) return [{ slug: 'sara-imran' }];
        if (sql.includes('FROM subscriptions') && sql.includes('status IN')) return usableSub ? [{ '?column?': 1 }] : [];
        if (sql.includes('FROM subscriptions')) return [{ '?column?': 1 }];
        return [];
      },
    },
  };
  const guard = new PlatformAuthGuard(jwt, usersRepo);

  assert.equal(await guard.canActivate(makeContext(token, '/api/platform/planning/tenant-1').ctx), true);

  usableSub = false;
  await assert.rejects(
    () => guard.canActivate(makeContext(token, '/api/platform/planning/tenant-1').ctx),
    /2-day free trial has ended/,
  );

  // Package purchase & auth/me remain allowed
  assert.equal(await guard.canActivate(makeContext(token, '/api/platform/auth/me').ctx), true);
  assert.equal(await guard.canActivate(makeContext(token, '/api/plans').ctx), true);
  assert.equal(await guard.canActivate(makeContext(token, '/api/billing/checkout', 'POST').ctx), true);
});

test('PlatformAuthService.me returns showWelcome on first dashboard visit and locked when 2-day trial expires', async () => {
  const now = Date.now();
  const coupleUser = {
    id: 'u1',
    email: 'couple@example.test',
    fullName: 'Sara Khan',
    role: PlatformRole.Owner,
    tenantId: 't1',
    organizationId: null,
    trialWelcomeSeenAt: null,
    createdAt: new Date(),
  };
  let entitlement = {
    planKey: PlanKey.Complete,
    planName: 'Complete',
    status: SubscriptionStatus.Active,
    billingCycle: BillingCycle.Monthly,
    features: ['memories', 'website'],
    isTrial: true,
    expiresAt: new Date(now + TRIAL_DAYS * 86_400_000).toISOString(),
    daysRemaining: TRIAL_DAYS,
    storageLimitBytes: null,
    eventLimit: null,
    trialDays: TRIAL_DAYS,
  };

  const service = new PlatformAuthService(
    { findOne: async () => coupleUser, save: async (u) => u }, // users
    {}, {}, {},
    { findOne: async () => ({ id: 't1', name: 'Sara & Ali', slug: 'sara-ali', status: 'active' }) }, // tenantRepo
    { findOne: async () => null, save: async (o) => o }, // organizations
    {}, {},
    { defaultTenantId: async () => 'default-tenant' }, // tenants
    { guestCodeFor: async () => '1234' }, // provisioning
    { listForUser: async () => [] }, // memberships
    { entitlement: async () => entitlement }, // subscriptions
    jwt, {}, { query: async () => [] }, {},
  );

  // First visit during active 2-day trial
  const first = await service.me('u1');
  assert.equal(first.dashboardAccess.showWelcome, true);
  assert.equal(first.dashboardAccess.locked, false);
  assert.equal(first.dashboardAccess.isTrial, true);
  assert.equal(first.dashboardAccess.trialDays, 2);

  // Acknowledge welcome modal
  await service.markTrialWelcomeSeen('u1');
  const second = await service.me('u1');
  assert.equal(second.dashboardAccess.showWelcome, false);
  assert.equal(second.dashboardAccess.locked, false);

  // Trial expires -> dashboard locked
  entitlement = {
    ...entitlement,
    status: SubscriptionStatus.Expired,
    features: [],
    expiresAt: new Date(now - 60_000).toISOString(),
    daysRemaining: 0,
  };
  const expired = await service.me('u1');
  assert.equal(expired.dashboardAccess.locked, true);
  assert.equal(expired.dashboardAccess.showWelcome, false);
  assert.equal(expired.dashboardAccess.packageHref, '/dashboard/package');
});
