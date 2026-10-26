require('reflect-metadata');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { mkdtemp, mkdir, readFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const sharp = require('sharp');
const { DataSource } = require('typeorm');
const { JwtService } = require('@nestjs/jwt');
const { Reflector } = require('@nestjs/core');
const { validate } = require('class-validator');
const { OrganizationEntity, TenantEntity, PlatformUserEntity } = require('../dist/platform/entities');
const { WeddingConfigEntity, AccessCodeEntity } = require('../dist/database/entities');
const { TenantService } = require('../dist/platform/tenancy/tenant.service');
const { OrganizationsService } = require('../dist/platform/organizations/organizations.service');
const { WeddingDateService } = require('../dist/platform/customer-data/wedding-date.service');
const { PlatformAuthGuard } = require('../dist/platform/auth/platform-auth.guard');
const { AdminGuard } = require('../dist/modules/admin/admin.guard');
const { UpdateWeddingDto } = require('../dist/modules/admin/admin.dto');
const { PlatformRole, TenantStatus } = require('../dist/platform/platform.enums');
const { UserRole } = require('../dist/common/enums');

const originalCwd = process.cwd();
const schema = 'wedding_branding_test_' + randomUUID().replaceAll('-', '');
const jwt = new JwtService({ secret: 'isolated-branding-test-secret' });
let bootstrap, db, filesRoot, tenants, organizations, dates;
const owner = org => ({ id: org.ownerUserId, email: 'test@example.invalid', role: PlatformRole.OrganizerOwner, organizationId: org.id, tenantId: null, tokenVersion: 0 });
const context = request => ({ switchToHttp: () => ({ getRequest: () => request }), getHandler: () => function settings() {} });
async function organization(name, logoUrl = null) {
  return db.getRepository(OrganizationEntity).save({ name, slug: randomUUID(), ownerUserId: randomUUID(), logoUrl });
}
async function wedding(org = null) {
  return db.getRepository(TenantEntity).save({ name: 'Test wedding', slug: randomUUID(), organizationId: org?.id ?? null });
}
async function png() {
  return { mimetype: 'image/png', buffer: await sharp({ create: { width: 20, height: 30, channels: 4, background: '#44885588' } }).png().toBuffer() };
}
before(async () => {
  try { process.loadEnvFile(path.join(originalCwd, '.env')); } catch {}
  const url = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  assert.ok(url, 'Set a local TEST_DATABASE_URL or DATABASE_URL');
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname), 'Tests require a local database');
  bootstrap = new DataSource({ type: 'postgres', url });
  await bootstrap.initialize();
  await bootstrap.query(`CREATE SCHEMA "${schema}"`);
  db = new DataSource({ type: 'postgres', url, schema, extra: { options: `-c search_path=${schema},public` }, entities: [OrganizationEntity, TenantEntity, WeddingConfigEntity, PlatformUserEntity, AccessCodeEntity], synchronize: true });
  await db.initialize();
  dates = new WeddingDateService(db);
  tenants = new TenantService(dates, db.getRepository(TenantEntity), db.getRepository(OrganizationEntity));
  organizations = new OrganizationsService(db.getRepository(OrganizationEntity));
  filesRoot = await mkdtemp(path.join(tmpdir(), 'wedding-branding-'));
  await mkdir(path.join(filesRoot, 'uploads'));
  process.chdir(filesRoot);
});
after(async () => {
  process.chdir(originalCwd);
  if (db?.isInitialized) await db.destroy();
  if (bootstrap?.isInitialized) {
    assert.match(schema, /^wedding_branding_test_[a-f0-9]+$/);
    await bootstrap.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await bootstrap.destroy();
  }
  if (filesRoot) {
    assert.ok(path.resolve(filesRoot).startsWith(path.join(tmpdir(), 'wedding-branding-')));
    await rm(filesRoot, { recursive: true, force: true });
  }
});

test('guest branding is scoped to the wedding organization; direct weddings use the original', async () => {
  const a = await organization('Agency A', '/uploads/a.webp');
  const b = await organization('Agency B', '/uploads/b.webp');
  const ta = await wedding(a), tb = await wedding(b), direct = await wedding();
  assert.equal(await tenants.branding(ta.id), a.logoUrl);
  assert.equal(await tenants.branding(tb.id), b.logoUrl);
  assert.equal(await tenants.branding(direct.id), null);
});

test('wedding overrides win; clearing them resumes live organizer branding for only that wedding', async () => {
  const org = await organization('Agency', '/uploads/agency.webp');
  const one = await wedding(org), two = await wedding(org);
  await dates.update(one.id, {}, { brideName: 'Emma', groomName: 'John', logoUrl: '/uploads/couple.webp' });
  assert.equal(await tenants.branding(one.id), '/uploads/couple.webp');
  assert.equal(await tenants.branding(two.id), '/uploads/agency.webp');
  await db.getRepository(OrganizationEntity).update(org.id, { logoUrl: '/uploads/new-agency.webp' });
  assert.equal(await tenants.branding(one.id), '/uploads/couple.webp');
  assert.equal(await tenants.branding(two.id), '/uploads/new-agency.webp');
  await dates.update(one.id, {}, { logoUrl: '' });
  assert.equal(await tenants.branding(one.id), '/uploads/new-agency.webp');
  await organizations.resetLogo(owner(org));
  assert.equal(await tenants.branding(one.id), null);
  assert.equal(await tenants.branding(two.id), null);
  const saved = await db.getRepository(WeddingConfigEntity).findOneByOrFail({ tenantId: one.id });
  assert.equal(saved.brideName, 'Emma');
  assert.equal(saved.groomName, 'John');
});

test('only an organizer owner can upload/reset and another organization stays unchanged', async () => {
  const org = await organization('Owner agency');
  const other = await organization('Other agency', '/uploads/other.webp');
  const principal = owner(org);
  for (const role of [PlatformRole.OrganizerStaff, PlatformRole.Owner, PlatformRole.Client]) {
    await assert.rejects(() => organizations.replaceLogo({ ...principal, role }, undefined), /Only the organiser account owner/);
    await assert.rejects(() => organizations.resetLogo({ ...principal, role }), /Only the organiser account owner/);
  }
  const saved = await organizations.replaceLogo(principal, await png());
  assert.match(saved.logoUrl, /^\/uploads\/[0-9]+-[a-f0-9-]+-logo\.webp$/);
  const meta = await sharp(await readFile(path.join(filesRoot, saved.logoUrl))).metadata();
  assert.equal(meta.format, 'webp');
  assert.equal(meta.hasAlpha, true);
  assert.equal((await db.getRepository(OrganizationEntity).findOneByOrFail({ id: other.id })).logoUrl, '/uploads/other.webp');
  await organizations.resetLogo(principal);
  assert.equal((await db.getRepository(OrganizationEntity).findOneByOrFail({ id: org.id })).logoUrl, null);
});

test('invalid image content cannot replace a saved logo', async () => {
  const org = await organization('Invalid file agency', '/uploads/existing.webp');
  await assert.rejects(() => organizations.replaceLogo(owner(org), { mimetype: 'image/png', buffer: Buffer.from('not an image') }), /could not be read/);
  await assert.rejects(() => organizations.replaceLogo(owner(org), { mimetype: 'image/svg+xml', buffer: Buffer.from('<svg/>') }), /Choose a PNG/);
  assert.equal((await db.getRepository(OrganizationEntity).findOneByOrFail({ id: org.id })).logoUrl, '/uploads/existing.webp');
});

test('platform guard binds logo changes to the database organization even with forged token claims', async () => {
  const org = await organization('Real agency', '/uploads/real.webp');
  const other = await organization('Forged target', '/uploads/protected.webp');
  const user = await db.getRepository(PlatformUserEntity).save({ id: org.ownerUserId, email: randomUUID() + '@example.invalid', fullName: 'Test owner', passwordHash: 'unused', role: PlatformRole.OrganizerOwner, organizationId: org.id, tokenVersion: 0 });
  const token = await jwt.signAsync({ sub: user.id, typ: 'platform', tokenVersion: 0, organizationId: other.id });
  const request = { headers: { authorization: `Bearer ${token}` } };
  await new PlatformAuthGuard(jwt, db.getRepository(PlatformUserEntity)).canActivate(context(request));
  assert.equal(request.platformUser.organizationId, org.id);
  await organizations.resetLogo(request.platformUser);
  assert.equal((await db.getRepository(OrganizationEntity).findOneByOrFail({ id: other.id })).logoUrl, '/uploads/protected.webp');
});

test('wedding admin cannot change another wedding logo using X-Tenant', async () => {
  const one = await wedding(), two = await wedding();
  await dates.update(two.id, {}, { logoUrl: '/uploads/protected-couple.webp' });
  const code = await db.getRepository(AccessCodeEntity).save({ code: '9182', label: 'Test admin', role: UserRole.Organizer, tenantId: one.id, tokenVersion: 0 });
  const token = await jwt.signAsync({ id: code.id, role: UserRole.Organizer, tokenVersion: 0 });
  const request = { tenantId: two.id, originalUrl: '/api/admin/wedding', headers: { authorization: `Bearer ${token}`, 'x-tenant': two.slug } };
  const guard = new AdminGuard(jwt, new Reflector(), db.getRepository(AccessCodeEntity), { assertForUrl: async () => {} });
  await guard.canActivate(context(request));
  assert.equal(request.tenantId, one.id);
  await dates.update(request.tenantId, {}, { logoUrl: '/uploads/own-couple.webp' });
  assert.equal(await tenants.branding(one.id), '/uploads/own-couple.webp');
  assert.equal(await tenants.branding(two.id), '/uploads/protected-couple.webp');
});

test('logo settings permit clearing and image URLs, rejecting executable schemes', async () => {
  for (const logoUrl of ['', '/uploads/logo.webp', 'https://example.com/logo.png']) {
    assert.equal((await validate(Object.assign(new UpdateWeddingDto(), { logoUrl }))).filter(e => e.property === 'logoUrl').length, 0);
  }
  for (const logoUrl of ['javascript:alert(1)', 'data:image/svg+xml,test', '/uploads/../private']) {
    assert.ok((await validate(Object.assign(new UpdateWeddingDto(), { logoUrl }))).some(e => e.property === 'logoUrl'));
  }
});
