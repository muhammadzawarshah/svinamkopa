require('reflect-metadata');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { DataSource } = require('typeorm');
const { validate } = require('class-validator');
const { OrganizationEntity, PlatformUserEntity, TenantInviteEntity, TenantEntity, TenantMemberEntity } = require('../dist/platform/entities');
const { TenantService } = require('../dist/platform/tenancy/tenant.service');
const { OrganizationsService } = require('../dist/platform/organizations/organizations.service');
const { InviteStaffDto, UpdateStaffJobRoleDto } = require('../dist/platform/organizations/organizations.dto');
const { StaffJobRole } = require('../dist/platform/organizations/staff-job-role');
const { PlatformRole } = require('../dist/platform/platform.enums');
const schema = 'wedding_team_roles_test_' + randomUUID().replaceAll('-', '');
let bootstrap, db, service, org, principal;
before(async () => {
  try { process.loadEnvFile('.env'); } catch {}
  const url = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  assert.ok(url && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname), 'Use a local test database');
  bootstrap = new DataSource({ type: 'postgres', url }); await bootstrap.initialize();
  await bootstrap.query(`CREATE SCHEMA "${schema}"`);
  await bootstrap.query(`CREATE FUNCTION "${schema}".uuid_generate_v4() RETURNS uuid LANGUAGE SQL AS 'SELECT gen_random_uuid()'`);
  db = new DataSource({ type: 'postgres', url, schema, installExtensions: false, extra: { options: `-c search_path=${schema},public` }, entities: [OrganizationEntity, PlatformUserEntity, TenantInviteEntity, TenantEntity, TenantMemberEntity], synchronize: true });
  await db.initialize();
  org = await db.getRepository(OrganizationEntity).save({ name: 'Role test agency', slug: randomUUID(), ownerUserId: randomUUID() });
  principal = { id: org.ownerUserId, organizationId: org.id, role: PlatformRole.OrganizerOwner, email: 'owner@example.invalid' };
  service = new OrganizationsService(db.getRepository(OrganizationEntity), db.getRepository(TenantEntity), db.getRepository(PlatformUserEntity), db.getRepository(TenantMemberEntity), db.getRepository(TenantInviteEntity));
  service.tenantService = new TenantService({}, db.getRepository(TenantEntity), db.getRepository(OrganizationEntity));
  service.config = { get: () => 'http://localhost:3000' };
  service.mail = { send: async () => ({ sent: false }) };
  service.auth = { issueToken: async user => ({ accessToken: 'test-only', user }) };
});
after(async () => {
  if (db?.isInitialized) await db.destroy();
  if (bootstrap?.isInitialized) {
    assert.match(schema, /^wedding_team_roles_test_[a-f0-9]+$/);
    await bootstrap.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await bootstrap.destroy();
  }
});

test('all six job roles survive invitation, preview, acceptance and team listing without granting wedding access', async () => {
  assert.equal(Object.values(StaffJobRole).length, 6);
  for (const jobRole of Object.values(StaffJobRole)) {
    const email = randomUUID() + '@example.invalid';
    const dto = Object.assign(new InviteStaffDto(), { email, jobRole });
    assert.deepEqual(await validate(dto), []);
    const result = await service.inviteStaff(principal, dto);
    const token = result.inviteUrl.split('/').pop();
    assert.equal((await service.previewInvite(token)).jobRole, jobRole);
    const pending = await service.listStaff(principal);
    assert.equal(pending.invites.find(invite => invite.email === email).jobRole, jobRole);
    const session = await service.acceptInvite(token, { fullName: 'Test team member', password: 'TestPassword1234' });
    const saved = await db.getRepository(PlatformUserEntity).findOneByOrFail({ id: session.user.id });
    assert.equal(saved.jobRole, jobRole);
    assert.equal(saved.role, PlatformRole.OrganizerStaff);
    assert.equal(saved.tenantId, null);
    assert.equal(await db.getRepository(TenantMemberEntity).countBy({ userId: saved.id }), 0);
    const member = (await service.listStaff(principal)).members.find(member => member.id === saved.id);
    assert.equal(member.jobRole, jobRole);
    assert.deepEqual(member.weddings, []);
  }
});

test('legacy invitations without a job role join as Other', async () => {
  const result = await service.inviteStaff(principal, { email: randomUUID() + '@example.invalid' });
  const session = await service.acceptInvite(result.inviteUrl.split('/').pop(), { fullName: 'Legacy member', password: 'TestPassword1234' });
  assert.equal(session.user.jobRole, StaffJobRole.Other);
});

test('only the organizer owner can change a staff job role in their own business', async () => {
  const member = (await service.listStaff(principal)).members[0];
  const before = await db.getRepository(PlatformUserEntity).findOneByOrFail({ id: member.id });
  await service.updateStaffJobRole(principal, member.id, StaffJobRole.WeddingPhotographer);
  const saved = await db.getRepository(PlatformUserEntity).findOneByOrFail({ id: member.id });
  assert.equal(saved.jobRole, StaffJobRole.WeddingPhotographer);
  assert.equal(saved.role, before.role);
  assert.equal(saved.organizationId, before.organizationId);
  const anotherOrg = await db.getRepository(OrganizationEntity).save({ name: 'Other agency', slug: randomUUID(), ownerUserId: randomUUID() });
  await assert.rejects(() => service.updateStaffJobRole({ ...principal, organizationId: anotherOrg.id }, member.id, StaffJobRole.Other), /not a team member/);
  await assert.rejects(() => service.updateStaffJobRole({ ...principal, role: PlatformRole.OrganizerStaff }, member.id, StaffJobRole.Other), /Only the organiser account owner/);
  assert.equal((await db.getRepository(PlatformUserEntity).findOneByOrFail({ id: member.id })).jobRole, StaffJobRole.WeddingPhotographer);
});

test('custom job labels never change account privileges and invalid labels are rejected', async () => {
  for (const jobRole of ['platform_super_admin', 'organizer_owner', 'custom_coordinator']) {
    const email=randomUUID()+'@example.invalid';
    const dto=Object.assign(new InviteStaffDto(),{email,jobRole});
    assert.deepEqual(await validate(dto),[]);
    const invitation=await service.inviteStaff(principal,dto);
    const session=await service.acceptInvite(invitation.inviteUrl.split('/').pop(),{fullName:'Custom label member',password:'TestPassword1234'});
    const saved=await db.getRepository(PlatformUserEntity).findOneByOrFail({id:session.user.id});
    assert.equal(saved.role,PlatformRole.OrganizerStaff);
    assert.equal(saved.organizationId,org.id);
    assert.equal(await db.getRepository(TenantMemberEntity).countBy({userId:saved.id}),0);
  }
  for(const jobRole of ['', 'x', 'x'.repeat(81)]) {
    assert.ok((await validate(Object.assign(new InviteStaffDto(),{email:'member@example.invalid',jobRole}))).some(error=>error.property==='jobRole'));
    assert.ok((await validate(Object.assign(new UpdateStaffJobRoleDto(),{jobRole}))).length);
  }
  assert.ok((await validate(new UpdateStaffJobRoleDto())).length);
});
