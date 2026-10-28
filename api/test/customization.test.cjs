require('reflect-metadata');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { DataSource } = require('typeorm');
const { OrganizationEntity, TenantEntity, TenantMemberEntity, PlatformUserEntity } = require('../dist/platform/entities');
const { WeddingConfigEntity } = require('../dist/database/entities');
const { MembershipService } = require('../dist/platform/tenancy/membership.service');
const { CustomizationService } = require('../dist/platform/customization/customization.service');
const { PlatformRole } = require('../dist/platform/platform.enums');
const schema = 'customization_test_' + randomUUID().replaceAll('-', '');
let bootstrap, db, service, one, two, owner, outsider, reader;
const empty = () => ({ texts: {}, images: {}, styles: {} });
before(async () => {
  try { process.loadEnvFile('.env'); } catch {}
  const url = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname));
  bootstrap = await new DataSource({ type: 'postgres', url }).initialize();
  await bootstrap.query('CREATE SCHEMA "' + schema + '"');
  db = await new DataSource({ type: 'postgres', url, schema, extra: { options: '-c search_path=' + schema + ',public' }, entities: [OrganizationEntity, TenantEntity, TenantMemberEntity, PlatformUserEntity, WeddingConfigEntity], synchronize: true }).initialize();
  await db.query('CREATE TABLE "' + schema + '".tenant_storage_files ("tenantId" uuid, key text, "expiresAt" timestamptz)');
  const repo = entity => db.getRepository(entity);
  const membership = new MembershipService(repo(TenantMemberEntity), repo(TenantEntity), repo(OrganizationEntity));
  service = new CustomizationService(repo(WeddingConfigEntity), repo(TenantEntity), repo(OrganizationEntity), membership);
  one = await repo(TenantEntity).save({ name: 'One', slug: randomUUID() });
  two = await repo(TenantEntity).save({ name: 'Two', slug: randomUUID() });
  owner = { id: randomUUID(), role: PlatformRole.Owner, tenantId: one.id };
  outsider = { id: randomUUID(), role: PlatformRole.Owner, tenantId: two.id };
  reader = { id: randomUUID(), role: PlatformRole.Client };
  await repo(TenantMemberEntity).save({ tenantId: one.id, userId: reader.id, permissions: [] });
});
after(async () => {
  if (db?.isInitialized) await db.destroy();
  if (bootstrap?.isInitialized) {
    assert.match(schema, /^customization_test_[a-f0-9]+$/);
    await bootstrap.query('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE');
    await bootstrap.destroy();
  }
});
test('owner saves literal text and colors for this wedding and page only', async () => {
  const content = { ...empty(), texts: { t_1234abcd: '<img onerror=alert(1)>Our day' }, styles: { page: { background: '#f0eedd', button: '#335544' } } };
  const saved = await service.save(owner, one.id, 'website', 0, content);
  assert.equal(saved.version, 1);
  assert.deepEqual(saved.pages.website, content);
  assert.equal(saved.pages.memories, undefined);
  assert.deepEqual((await service.read(two.id)).pages, {});
  assert.equal((await service.editor(owner, one.id)).canEdit, true);
});
test('unrelated owner and read-only member cannot change the wedding', async () => {
  await assert.rejects(() => service.save(outsider, one.id, 'website', 1, empty()), { status: 404 });
  assert.equal((await service.editor(reader, one.id)).canEdit, false);
  await assert.rejects(() => service.save(reader, one.id, 'website', 1, empty()), { status: 403 });
});
test('rejects injected styles, selectors and external images', async () => {
  for (const content of [ { ...empty(), styles: { page: { background: 'red;display:none' } } }, { ...empty(), texts: { 'x"]{display:none}': 'x' } }, { ...empty(), images: { i_1234abcd: 'https://foreign.test/x.jpg' } }, { ...empty(), images: { i_1234abcd: '/uploads/x.svg' } } ]) {
    await assert.rejects(() => service.save(owner, one.id, 'website', 1, content), { status: 400 });
  }
});
test('images must be stored for this wedding', async () => {
  await db.query('INSERT INTO "' + schema + '".tenant_storage_files VALUES ($1,$2,NULL)', [two.id, '/uploads/foreign.jpg']);
  await assert.rejects(() => service.save(owner, one.id, 'website', 1, { ...empty(), images: { i_1234abcd: '/uploads/foreign.jpg' } }), { status: 403 });
  await db.query('INSERT INTO "' + schema + '".tenant_storage_files VALUES ($1,$2,NULL)', [one.id, '/uploads/owned.jpg']);
  const saved = await service.save(owner, one.id, 'memories', 1, { ...empty(), images: { i_1234abcd: '/uploads/owned.jpg' } });
  assert.equal(saved.pages.memories.images.i_1234abcd, '/uploads/owned.jpg');
  assert.equal(saved.pages.website.texts.t_1234abcd, '<img onerror=alert(1)>Our day');
});
test('concurrent saves detect stale versions without overwriting another page', async () => {
  const results = await Promise.allSettled([service.save(owner, one.id, 'website', 2, empty()), service.save(owner, one.id, 'memories', 2, empty())]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  const rejected = results.find(result => result.status === 'rejected');
  assert.equal(rejected.reason.status, 409);
  assert.equal((await service.read(one.id)).version, 3);
});

test('customized images are included in wedding data exports and cleanup', () => {
  const { mediaUrls } = require('../dist/platform/customer-data/data-files');
  const urls = mediaUrls({ siteCustomization: { version: 1, pages: { website: { images: { i_1234abcd: '/uploads/owned.jpg' }, texts: { t_1234abcd: '/uploads/not-media.jpg' } } } } });
  assert.deepEqual([...urls], ['/uploads/owned.jpg']);
});

test('saved layout order is scoped to one wedding and page and can be reset', async () => {
  const before = await service.read(one.id), other = await service.read(two.id);
  const content = { ...empty(), texts: { t_1234abcd: 'My wedding' }, layout: { g_1234abcd: ['b_87654321', 'b_1234abcd'] } };
  const saved = await service.save(owner, one.id, 'website', before.version, content);
  assert.deepEqual(saved.pages.website.layout, content.layout);
  assert.deepEqual((await service.read(one.id)).pages.website.layout, content.layout);
  assert.deepEqual(saved.pages.memories, before.pages.memories);
  assert.deepEqual(await service.read(two.id), other);
  await assert.rejects(() => service.save(outsider, one.id, 'website', saved.version, content), { status: 404 });
  await assert.rejects(() => service.save(reader, one.id, 'website', saved.version, content), { status: 403 });
  const reset = await service.save(owner, one.id, 'website', saved.version, { ...content, layout: {} });
  assert.deepEqual(reset.pages.website.layout, {});
  assert.deepEqual(reset.pages.website.texts, content.texts);
});
test('rejects malformed, injected, duplicate and oversized layout references', async () => {
  const current = await service.read(one.id);
  for (const layout of [[], { page: ['b_1234abcd'] }, { g_1234abcd: 'b_1234abcd' }, { g_1234abcd: ['body{display:none}'] }, { g_1234abcd: [null] }, { g_1234abcd: ['b_1234abcd', 'b_1234abcd'] }, { g_1234abcd: Array.from({ length: 81 }, (_, i) => 'b_' + i.toString(16).padStart(8, '0')) }]) {
    await assert.rejects(() => service.save(owner, one.id, 'website', current.version, { ...empty(), layout }), { status: 400 });
  }
  assert.equal((await service.read(one.id)).version, current.version);
});

test('organizers cannot customize wedding pages via OnPageEditor', async () => {
  const current = await service.read(one.id);
  const organizerOwner = { id: randomUUID(), role: PlatformRole.OrganizerOwner, organizationId: randomUUID() };
  const organizerStaff = { id: randomUUID(), role: PlatformRole.OrganizerStaff, organizationId: randomUUID() };
  await assert.rejects(() => service.editor(organizerOwner, one.id), { status: 403 });
  await assert.rejects(() => service.editor(organizerStaff, one.id), { status: 403 });
  await assert.rejects(() => service.save(organizerOwner, one.id, 'website', current.version, empty()), { status: 403 });
  await assert.rejects(() => service.save(organizerStaff, one.id, 'website', current.version, empty()), { status: 403 });
});
