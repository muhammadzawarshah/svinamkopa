require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ConfigService } = require('@nestjs/config');
const { GUARDS_METADATA } = require('@nestjs/common/constants');
const { PlatformDeveloperGuard } = require('../dist/platform/developer/platform-developer.guard');
const { PlatformSuperAdminGuard } = require('../dist/platform/auth/platform-super-admin.guard');
const { DeveloperController } = require('../dist/platform/developer/developer.controller');
const { DeveloperService } = require('../dist/platform/developer/developer.service');
const { PlatformAuthService } = require('../dist/platform/auth/platform-auth.service');
function auth(role, options = {}) {
  const user = { id: 'dev-test', email: 'test@example.invalid', role, active: true, tokenVersion: 2, ...options };
  const jwt = { verifyAsync: async () => ({ sub: user.id, typ: 'platform', role: 'platform_developer', tokenVersion: 2 }) };
  const repository = { findOne: async () => user };
  const request = { headers: { authorization: 'Bearer test-token' } };
  return { jwt, repository, request, context: { switchToHttp: () => ({ getRequest: () => request }) } };
}
test('only the developer database role passes the developer guard', async () => {
  const allowed = auth('platform_developer');
  assert.equal(await new PlatformDeveloperGuard(allowed.jwt, allowed.repository).canActivate(allowed.context), true);
  for (const role of ['platform_super_admin','platform_support','organizer_owner','organizer_staff','owner','client']) {
    const denied = auth(role);
    await assert.rejects(new PlatformDeveloperGuard(denied.jwt, denied.repository).canActivate(denied.context), /Developer accounts only/);
  }
});
test('developer tokens cannot pass the existing Super Admin guard', async () => {
  const fixture = auth('platform_developer');
  await assert.rejects(new PlatformSuperAdminGuard(fixture.jwt, fixture.repository).canActivate(fixture.context), /Platform administrators only/);
});
test('inactive and revoked developer sessions fail before developer access', async () => {
  for (const options of [{ active: false }, { tokenVersion: 3 }]) {
    const fixture = auth('platform_developer', options);
    await assert.rejects(new PlatformDeveloperGuard(fixture.jwt, fixture.repository).canActivate(fixture.context));
  }
});
test('all developer controller routes are guarded by default', () => {
  assert.ok(Reflect.getMetadata(GUARDS_METADATA, DeveloperController).includes(PlatformDeveloperGuard));
});
test('monitoring reports configuration without returning credentials or raw errors', async () => {
  const config = new ConfigService({ STRIPE_SECRET_KEY: 'secret-card-value', SMTP_HOST: 'private-mail-host', JWT_SECRET: 'secret-jwt-value', DATABASE_URL: 'secret-database-url' });
  const db = { query: async sql => {
    if (sql === 'SELECT 1') return [{ '?column?': 1 }];
    if (sql.includes('AS users')) return [{ users: 9, weddings: 3, organizers: 2, failedSignIns24h: 1 }];
    if (sql.includes('AS purchased')) return [{ balance: 12, purchased: 10, used: 3, pendingPurchases: 1, unpricedPackages: 2 }];
    return [];
  } };
  const result = await new DeveloperService(db, config).overview();
  assert.equal(result.database.status, 'connected'); assert.equal(result.metrics.users, 9);
  assert.equal(result.services.find(s => s.key === 'stripe').configured, true);
  assert.equal(result.services.find(s => s.key === 'paypal').configured, false);
  const serialized = JSON.stringify(result);
  for (const secret of ['secret-card-value','private-mail-host','secret-jwt-value','secret-database-url']) assert.ok(!serialized.includes(secret));
});
test('database failure yields an explicit unavailable state without leaking diagnostics', async () => {
  const result = await new DeveloperService({ query: async () => { throw Error('postgres://secret-password@private-host'); } }, new ConfigService()).overview();
  assert.equal(result.database.status, 'unavailable'); assert.equal(result.monitoringAvailable, false); assert.equal(result.metrics, null);
  assert.ok(!JSON.stringify(result).includes('secret-password'));
});
test('monitoring table failures preserve API and connection status', async () => {
  const result = await new DeveloperService({ query: async sql => { if (sql === 'SELECT 1') return []; throw Error('missing internal table'); } }, new ConfigService()).overview();
  assert.equal(result.database.status, 'connected'); assert.equal(result.monitoringAvailable, false);
  assert.ok(!JSON.stringify(result).includes('missing internal table'));
});
test('developer provisioning has no default credentials and never promotes another account role', async () => {
  const service = Object.create(PlatformAuthService.prototype);
  let queried = false;
  service.users = { findOne: async () => { queried = true; return { role: 'platform_super_admin' }; } };
  service.config = new ConfigService();
  await service.ensurePlatformDeveloper(); assert.equal(queried, false);
  service.config = new ConfigService({ PLATFORM_DEVELOPER_EMAIL: 'developer@example.invalid', PLATFORM_DEVELOPER_PASSWORD: 'LongDeveloperPassword123' });
  await assert.rejects(service.ensurePlatformDeveloper(), /another account role/);
});
