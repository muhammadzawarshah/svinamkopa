require('reflect-metadata');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { DataSource } = require('typeorm');
const { NestFactory } = require('@nestjs/core');
const { Module, ValidationPipe } = require('@nestjs/common');
const { ConfigModule } = require('@nestjs/config');
const { TypeOrmModule } = require('@nestjs/typeorm');
const { JwtService } = require('@nestjs/jwt');
const { OrganizationEntity, PlatformUserEntity, TenantEntity } = require('../dist/platform/entities');
const { TeamMessageEntity } = require('../dist/platform/team-chat/team-message.entity');
const { TeamChatModule } = require('../dist/platform/team-chat/team-chat.module');
const { ensureTeamChatSchema } = require('../dist/platform/team-chat/team-chat.schema');
const { PlatformRole, TenantStatus } = require('../dist/platform/platform.enums');
const { StaffJobRole } = require('../dist/platform/organizations/staff-job-role');
const defaultDueAt = new Date(Date.now() + 30 * 86400000).toISOString();
const schema = 'wedding_chat_test_' + randomUUID().replaceAll('-', '');
let bootstrap, app, db, base, jwt, orgA, orgB, ownerA, ownerB, staffA, staffB, couple, weddingA, weddingA2, weddingB;
async function account(organizationId, role, extra = {}) {
  const result = await db.getRepository(PlatformUserEntity).save({ email: randomUUID() + '@example.invalid', fullName: 'Chat test member', passwordHash: 'not-a-login', role, organizationId, ...extra });
  return { ...result, token: await jwt.signAsync({ sub: result.id, typ: 'platform', tokenVersion: result.tokenVersion }) };
}
async function request(user, route, method = 'GET', body) {
  if (method === 'POST' && route.endsWith('/tasks') && body && !Object.hasOwn(body, 'tenantId')) body = { ...body, tenantId: weddingA.id };
  if (method === 'POST' && route.endsWith('/tasks') && body && !Object.hasOwn(body, 'dueAt')) body = { ...body, dueAt: defaultDueAt };
  const response = await fetch(base + route, { method, headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: `Bearer ${user.token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: response.status, body: await response.json() };
}
const send = (user, peer, body, id = randomUUID()) => request(user, `/${peer.id}/messages`, 'POST', { body, clientMessageId: id });
before(async () => {
  try { process.loadEnvFile('.env'); } catch {}
  const url = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  assert.ok(url && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname), 'Tests require a local database');
  bootstrap = new DataSource({ type: 'postgres', url }); await bootstrap.initialize();
  await bootstrap.query(`CREATE SCHEMA "${schema}"`);
  class ChatTestApp {}
  Module({ imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), TypeOrmModule.forRoot({ type: 'postgres', url, schema, extra: { options: `-c search_path=${schema},public` }, autoLoadEntities: true, synchronize: true }), TeamChatModule] })(ChatTestApp);
  app = await NestFactory.create(ChatTestApp, { logger: false });
  app.setGlobalPrefix('api'); app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(0, '127.0.0.1');
  base = (await app.getUrl()) + '/api/platform/team-chat';
  db = app.get(DataSource); jwt = app.get(JwtService);
  // The production schema path must also be safe to run repeatedly.
  await ensureTeamChatSchema(db); await ensureTeamChatSchema(db);
  orgA = await db.getRepository(OrganizationEntity).save({ name: 'Chat agency A', slug: randomUUID(), ownerUserId: randomUUID() });
  orgB = await db.getRepository(OrganizationEntity).save({ name: 'Chat agency B', slug: randomUUID(), ownerUserId: randomUUID() });
  ownerA = await account(orgA.id, PlatformRole.OrganizerOwner, { id: orgA.ownerUserId, fullName: 'Organizer A' });
  ownerB = await account(orgB.id, PlatformRole.OrganizerOwner, { id: orgB.ownerUserId, fullName: 'Organizer B' });
  weddingA = await db.getRepository(TenantEntity).save({ name: 'Ayesha & Hamza', slug: randomUUID(), organizationId: orgA.id });
  weddingA2 = await db.getRepository(TenantEntity).save({ name: 'Sara & Ali', slug: randomUUID(), organizationId: orgA.id });
  weddingB = await db.getRepository(TenantEntity).save({ name: 'Private other wedding', slug: randomUUID(), organizationId: orgB.id });
  staffA = [];
  for (const jobRole of Object.values(StaffJobRole)) staffA.push(await account(orgA.id, PlatformRole.OrganizerStaff, { jobRole, fullName: jobRole }));
  staffB = await account(orgB.id, PlatformRole.OrganizerStaff, { jobRole: StaffJobRole.WeddingPlanner });
  couple = await account(null, PlatformRole.Owner);
});
after(async () => {
  if (app) await app.close();
  if (bootstrap?.isInitialized) {
    assert.match(schema, /^wedding_chat_test_[a-f0-9]+$/);
    await bootstrap.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await bootstrap.destroy();
  }
});

test('organizer can chat with every team job role and each member can reply', async () => {
  for (const staff of staffA) {
    const sent = await send(ownerA, staff, 'Please share your wedding update.');
    assert.equal(sent.status, 201); assert.equal(sent.body.senderId, ownerA.id);
    const reply = await send(staff, ownerA, 'The arrangements are ready.');
    assert.equal(reply.status, 201);
    const history = await request(staff, `/${ownerA.id}/messages`);
    assert.equal(history.status, 200); assert.equal(history.body.messages.length, 2);
    assert.equal(history.body.messages[1].body, 'The arrangements are ready.');
  }
});

test('contact lists expose only the organizer-team pairing in the current business', async () => {
  const ownerContacts = await request(ownerA, '/contacts');
  assert.equal(ownerContacts.status, 200);
  assert.deepEqual(ownerContacts.body.map(c => c.id).sort(), staffA.map(c => c.id).sort());
  assert.equal(new Set(ownerContacts.body.map(c => c.jobRole)).size, 6);
  const staffContacts = await request(staffA[0], '/contacts');
  assert.deepEqual(staffContacts.body.map(c => c.id), [ownerA.id]);
  assert.ok(!JSON.stringify(ownerContacts.body).includes(ownerB.email));
});

test('other organizations, staff-to-staff chats, self-chats and non-team accounts are denied', async () => {
  for (const [sender, recipient] of [[ownerA, staffB], [staffA[0], ownerB], [staffA[0], staffA[1]], [ownerA, ownerA]]) {
    assert.equal((await send(sender, recipient, 'Forbidden')).status, 404);
    assert.equal((await request(sender, `/${recipient.id}/messages`)).status, 404);
  }
  assert.equal((await request(couple, '/contacts')).status, 403);
  assert.equal((await request(null, '/contacts')).status, 401);
  assert.equal((await send(couple, ownerA, 'Forbidden')).status, 403);
});

test('retries are duplicate-safe, including concurrent requests, and cannot reuse IDs for another message', async () => {
  const id = randomUUID();
  const results = await Promise.all([send(ownerA, staffA[0], 'A single message', id), send(ownerA, staffA[0], 'A single message', id)]);
  assert.ok(results.every(result => result.status === 201));
  assert.equal(results[0].body.id, results[1].body.id);
  assert.equal(await db.getRepository(TeamMessageEntity).countBy({ senderId: ownerA.id, clientMessageId: id }), 1);
  assert.equal((await send(ownerA, staffA[0], 'Different content', id)).status, 409);
  assert.equal((await send(ownerA, staffA[1], 'A single message', id)).status, 409);
});

test('pagination is complete even for messages separated by PostgreSQL microseconds', async () => {
  const staff = await account(orgA.id, PlatformRole.OrganizerStaff);
  await db.query(`INSERT INTO team_messages (id,"organizationId","senderId","recipientId","clientMessageId",body,"createdAt")
    SELECT gen_random_uuid(),$1,$2,$3,gen_random_uuid(),'Message ' || n, date_trunc('milliseconds',now()) + n * interval '1 microsecond' FROM generate_series(1,75) n`, [orgA.id, ownerA.id, staff.id]);
  const latest = await request(ownerA, `/${staff.id}/messages`);
  assert.equal(latest.body.messages.length, 50); assert.equal(latest.body.hasMore, true);
  assert.equal(latest.body.messages[0].body, 'Message 26');
  const older = await request(ownerA, `/${staff.id}/messages?before=${latest.body.messages[0].id}`);
  assert.equal(older.body.messages.length, 25); assert.equal(older.body.hasMore, false);
  assert.equal(older.body.messages[0].body, 'Message 1');
  assert.equal(new Set([...older.body.messages, ...latest.body.messages].map(m => m.id)).size, 75);
  const foreign = await send(ownerB, staffB, 'Private to agency B');
  assert.equal((await request(ownerA, `/${staff.id}/messages?before=${foreign.body.id}`)).status, 404);
});

test('read receipts and unread counts stop at the displayed message and never mark another thread', async () => {
  const staff = await account(orgA.id, PlatformRole.OrganizerStaff);
  const first = (await send(ownerA, staff, 'First')).body;
  const second = (await send(ownerA, staff, 'Second')).body;
  assert.equal((await request(staff, '/contacts')).body[0].unreadCount, 2);
  await request(staff, `/${ownerA.id}/messages`);
  assert.equal((await request(staff, '/contacts')).body[0].unreadCount, 2, 'Fetching history does not mark messages read');
  assert.equal((await request(staff, `/${ownerA.id}/read`, 'POST', { throughId: first.id })).status, 201);
  assert.equal((await request(staff, '/contacts')).body[0].unreadCount, 1);
  let history = (await request(ownerA, `/${staff.id}/messages`)).body.messages;
  assert.ok(history.find(m => m.id === first.id).readAt);
  assert.equal(history.find(m => m.id === second.id).readAt, null);
  const foreign = (await send(ownerA, staffA[1], 'Other thread')).body;
  assert.equal((await request(staff, `/${ownerA.id}/read`, 'POST', { throughId: foreign.id })).status, 404);
  await request(staff, `/${ownerA.id}/read`, 'POST', { throughId: second.id });
  assert.equal((await request(staff, '/contacts')).body[0].unreadCount, 0);
});

test('sender and organization are resolved from the account, ignoring forged payload claims', async () => {
  const token = await jwt.signAsync({ sub: ownerA.id, typ: 'platform', tokenVersion: 0, organizationId: orgB.id, role: PlatformRole.SuperAdmin });
  const result = await request({ token }, `/${staffA[0].id}/messages`, 'POST', { body: 'Authenticated sender', clientMessageId: randomUUID(), senderId: ownerB.id, organizationId: orgB.id });
  assert.equal(result.status, 201); assert.equal(result.body.senderId, ownerA.id);
  const saved = await db.getRepository(TeamMessageEntity).findOneByOrFail({ id: result.body.id });
  assert.equal(saved.organizationId, orgA.id);
});

test('removed, deactivated and suspended team accounts lose access to saved conversations', async () => {
  const staff = await account(orgA.id, PlatformRole.OrganizerStaff);
  const message = await send(ownerA, staff, 'Saved but private');
  await db.getRepository(PlatformUserEntity).update(staff.id, { active: false });
  assert.equal((await request(staff, '/contacts')).status, 401);
  assert.equal((await request(ownerA, `/${staff.id}/messages`)).status, 404);
  await db.getRepository(PlatformUserEntity).update(staff.id, { active: true, organizationId: null });
  assert.equal((await request(staff, '/contacts')).status, 403);
  assert.ok(await db.getRepository(TeamMessageEntity).findOneBy({ id: message.body.id }));
  await db.getRepository(OrganizationEntity).update(orgB.id, { status: TenantStatus.Suspended });
  assert.equal((await request(ownerB, '/contacts')).status, 403);
});

test('messages reject blanks, oversized text, invalid IDs and expired sessions', async () => {
  for (const body of ['', '   \n ', 'x'.repeat(4001)]) assert.equal((await send(ownerA, staffA[0], body)).status, 400);
  assert.equal((await send(ownerA, staffA[0], 'Hello', 'not-a-uuid')).status, 400);
  assert.equal((await request(ownerA, '/not-a-uuid/messages')).status, 400);
  assert.equal((await request({ token: 'invalid' }, '/contacts')).status, 401);
  const text = 'A line\nAnother line <script>text only</script>';
  assert.equal((await send(ownerA, staffA[0], text)).body.body, text);
});


test('organizer assigns separate permanent tasks to each role and members only see their own', async () => {
  for (const staff of staffA) {
    const created = await request(ownerA, `/${staff.id}/tasks`, 'POST', { title: `Task for ${staff.jobRole}`, clientTaskId: randomUUID() });
    assert.equal(created.status, 201);
    assert.equal(created.body.assigneeId, staff.id);
    assert.equal(created.body.organizerId, ownerA.id);
    assert.equal(created.body.completedAt, null);
    const rows = await request(staff, `/${ownerA.id}/tasks`);
    assert.equal(rows.status, 200);
    assert.ok(rows.body.every(task => task.assigneeId === staff.id));
    assert.ok(rows.body.some(task => task.id === created.body.id));
    assert.equal((await request(staff, `/${staffA.find(other => other.id !== staff.id).id}/tasks`)).status, 404);
  }
});

test('only the assignee can complete a task and completion retries retain the timestamp', async () => {
  const created = (await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', { title: 'Confirm the seating plan', clientTaskId: randomUUID() })).body;
  assert.equal((await request(ownerA, `/${staffA[0].id}/tasks/${created.id}/complete`, 'POST')).status, 403);
  assert.equal((await request(staffA[1], `/${ownerA.id}/tasks/${created.id}/complete`, 'POST')).status, 404);
  const done = await request(staffA[0], `/${ownerA.id}/tasks/${created.id}/complete`, 'POST');
  assert.equal(done.status, 201); assert.ok(done.body.completedAt);
  const again = await request(staffA[0], `/${ownerA.id}/tasks/${created.id}/complete`, 'POST');
  assert.equal(again.body.completedAt, done.body.completedAt);
  const rows = (await request(ownerA, `/${staffA[0].id}/tasks`)).body;
  assert.equal(rows.find(task => task.id === created.id).completedAt, done.body.completedAt);
  for (const actor of [ownerA, staffA[0]]) {
    const peer = actor.id === ownerA.id ? staffA[0] : ownerA;
    for (const method of ['DELETE', 'PATCH']) assert.equal((await request(actor, `/${peer.id}/tasks/${created.id}`, method, { title: 'Erased', completedAt: null })).status, 404);
  }
  assert.equal((await request(staffA[0], `/${ownerA.id}/tasks`)).body.find(task => task.id === created.id).title, 'Confirm the seating plan');
});

test('task retries are duplicate-safe and references cannot target another member or title', async () => {
  const payload = { title: 'One task only', clientTaskId: randomUUID() };
  const results = await Promise.all([request(ownerA, `/${staffA[0].id}/tasks`, 'POST', payload), request(ownerA, `/${staffA[0].id}/tasks`, 'POST', payload)]);
  assert.ok(results.every(row => row.status === 201));
  assert.equal(results[0].body.id, results[1].body.id);
  assert.equal((await request(ownerA, `/${staffA[1].id}/tasks`, 'POST', payload)).status, 409);
  assert.equal((await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', { ...payload, title: 'Changed' })).status, 409);
});

test('task assignment rejects staff, outsiders, forged assignees and invalid inputs', async () => {
  const payload = { title: 'Assigned safely', clientTaskId: randomUUID() };
  assert.equal((await request(staffA[0], `/${ownerA.id}/tasks`, 'POST', payload)).status, 403);
  assert.equal((await request(ownerA, `/${staffB.id}/tasks`, 'POST', payload)).status, 404);
  assert.equal((await request(couple, `/${ownerA.id}/tasks`)).status, 403);
  assert.equal((await request(null, `/${ownerA.id}/tasks`)).status, 401);
  for (const title of ['', '   ', 'x'.repeat(501)]) assert.equal((await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', { ...payload, title })).status, 400);
  assert.equal((await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', { ...payload, clientTaskId: 'invalid' })).status, 400);
  const saved = await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', { ...payload, assigneeId: staffB.id, organizerId: ownerB.id, organizationId: orgB.id, completedAt: new Date().toISOString() });
  assert.equal(saved.status, 201); assert.equal(saved.body.assigneeId, staffA[0].id); assert.equal(saved.body.organizationId, orgA.id); assert.equal(saved.body.completedAt, null);
});

test('deactivated members lose access to retained tasks', async () => {
  const staff = await account(orgA.id, PlatformRole.OrganizerStaff);
  await request(ownerA, `/${staff.id}/tasks`, 'POST', { title: 'Retain this record', clientTaskId: randomUUID() });
  await db.getRepository(PlatformUserEntity).update(staff.id, { active: false });
  assert.equal((await request(staff, `/${ownerA.id}/tasks`)).status, 401);
  assert.equal((await request(ownerA, `/${staff.id}/tasks`)).status, 404);
  assert.equal((await db.query('SELECT count(*)::int AS count FROM team_tasks WHERE "assigneeId"=$1', [staff.id]))[0].count, 1);
});

test('task wedding is mandatory, organization scoped and included on both sides', async () => {
  const options = await request(ownerA, '/task-weddings');
  assert.equal(options.status, 200);
  assert.deepEqual(new Set(options.body.map(w => w.id)), new Set([weddingA.id, weddingA2.id]));
  assert.equal((await request(staffA[0], '/task-weddings')).status, 403);
  for (const tenantId of [undefined, null, '', 'invalid']) assert.equal((await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', { title: 'Wedding check', clientTaskId: randomUUID(), tenantId })).status, 400);
  assert.equal((await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', { title: 'Foreign wedding', clientTaskId: randomUUID(), tenantId: weddingB.id })).status, 404);
  const payload = { title: 'Prepare the cake', clientTaskId: randomUUID(), tenantId: weddingA2.id };
  const saved = await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', payload);
  assert.equal(saved.status, 201); assert.equal(saved.body.tenantId, weddingA2.id); assert.equal(saved.body.weddingName, weddingA2.name);
  assert.equal((await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', { ...payload, tenantId: weddingA.id })).status, 409);
  const rows = await request(staffA[0], `/${ownerA.id}/tasks`);
  assert.equal(rows.body.find(task => task.id === saved.body.id).weddingName, weddingA2.name);
});
test('completion creates one member chat message and organizer notification, including wedding and member', async () => {
  const task = (await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', { title: 'Notification test task', clientTaskId: randomUUID(), tenantId: weddingA.id })).body;
  const done = await Promise.all([request(staffA[0], `/${ownerA.id}/tasks/${task.id}/complete`, 'POST'), request(staffA[0], `/${ownerA.id}/tasks/${task.id}/complete`, 'POST')]);
  assert.ok(done.every(result => result.status === 201));
  assert.equal(done[0].body.completedAt, done[1].body.completedAt);
  const rows = await db.query('SELECT * FROM platform_notifications WHERE "dedupeKey"=$1', ['team-task-completed:' + task.id]);
  assert.equal(rows.length, 1); assert.equal(rows[0].userId, ownerA.id); assert.equal(rows[0].tenantId, weddingA.id);
  assert.equal(rows[0].type, 'task_completed'); assert.ok(rows[0].body.includes(weddingA.name)); assert.ok(rows[0].body.includes(staffA[0].fullName)); assert.ok(rows[0].body.includes(task.title));
  const messages = await db.getRepository(TeamMessageEntity).findBy({ senderId: staffA[0].id, recipientId: ownerA.id, body: rows[0].body });
  assert.equal(messages.length, 1);
  const message = messages[0];
  assert.equal(message.organizationId, orgA.id); assert.equal(message.readAt, null);
  for (const [viewer, peer] of [[ownerA, staffA[0]], [staffA[0], ownerA]]) {
    const history = await request(viewer, `/${peer.id}/messages`);
    assert.equal(history.status, 200);
    assert.ok(history.body.messages.some(row => row.id === message.id && row.body === rows[0].body));
  }
  const contact = (await request(ownerA, '/contacts')).body.find(row => row.id === staffA[0].id);
  assert.equal(contact.lastMessage.id, message.id); assert.ok(contact.unreadCount > 0);
  await request(staffA[0], `/${ownerA.id}/tasks/${task.id}/complete`, 'POST');
  assert.equal(await db.getRepository(TeamMessageEntity).countBy({ senderId: staffA[0].id, recipientId: ownerA.id, body: rows[0].body }), 1);

  const { NotificationsService } = require('../dist/platform/notifications/notifications.service');
  const inbox = app.get(NotificationsService);
  assert.ok((await inbox.inbox(ownerA.id)).items.some(item => item.id === rows[0].id));
  assert.ok(!(await inbox.inbox(ownerB.id)).items.some(item => item.id === rows[0].id));
  await assert.rejects(() => inbox.markRead(ownerB.id, rows[0].id), { status: 404 });
  await inbox.markRead(ownerA.id, rows[0].id);
  assert.ok((await inbox.inbox(ownerA.id)).items.find(item => item.id === rows[0].id).readAt);
});
test('failed notification insert rolls back completion and can safely retry', async () => {
  const task = (await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', { title: 'Atomic completion', clientTaskId: randomUUID() })).body;
  await db.query('ALTER TABLE platform_notifications ADD CONSTRAINT test_notification_failure CHECK (type <> \'task_completed\') NOT VALID');
  try {
    assert.equal((await request(staffA[0], `/${ownerA.id}/tasks/${task.id}/complete`, 'POST')).status, 500);
    assert.equal((await db.query('SELECT "completedAt" FROM team_tasks WHERE id=$1', [task.id]))[0].completedAt, null);
    assert.equal((await db.query('SELECT count(*)::int AS count FROM team_messages WHERE body LIKE $1 AND "senderId"=$2', ['%Atomic completion%', staffA[0].id]))[0].count, 0);

  } finally { await db.query('ALTER TABLE platform_notifications DROP CONSTRAINT test_notification_failure'); }
  assert.equal((await request(staffA[0], `/${ownerA.id}/tasks/${task.id}/complete`, 'POST')).status, 201);
});

test('failed automatic chat insert rolls back both completion and notification', async () => {
  const task = (await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', { title: 'Chat insertion rollback task', clientTaskId: randomUUID() })).body;
  await db.query("ALTER TABLE team_messages ADD CONSTRAINT test_completion_message_failure CHECK (body NOT LIKE '%Chat insertion rollback task%') NOT VALID");
  try {
    assert.equal((await request(staffA[0], `/${ownerA.id}/tasks/${task.id}/complete`, 'POST')).status, 500);
    assert.equal((await db.query('SELECT "completedAt" FROM team_tasks WHERE id=$1', [task.id]))[0].completedAt, null);
    assert.equal((await db.query('SELECT count(*)::int AS count FROM platform_notifications WHERE "dedupeKey"=$1', ['team-task-completed:' + task.id]))[0].count, 0);
  } finally { await db.query('ALTER TABLE team_messages DROP CONSTRAINT test_completion_message_failure'); }
  assert.equal((await request(staffA[0], `/${ownerA.id}/tasks/${task.id}/complete`, 'POST')).status, 201);
  assert.equal((await db.query('SELECT count(*)::int AS count FROM team_messages WHERE body LIKE $1 AND "senderId"=$2', ['%Chat insertion rollback task%', staffA[0].id]))[0].count, 1);
  assert.equal((await db.query('SELECT count(*)::int AS count FROM platform_notifications WHERE "dedupeKey"=$1', ['team-task-completed:' + task.id]))[0].count, 1);
});


test('assignment requires a future zoned deadline and deadline cannot be changed using a retry ID', async () => {
  const payload = { title: 'Required deadline', tenantId: weddingA.id, clientTaskId: randomUUID() };
  for (const dueAt of [undefined, null, '', 'invalid', '2026-02-30T12:00:00Z', '2027-01-01', '2027-01-01T12:00', new Date(Date.now() - 60000).toISOString()]) {
    assert.equal((await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', { ...payload, dueAt })).status, 400, String(dueAt));
  }
  const created = await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', payload);
  assert.equal(created.status, 201); assert.equal(created.body.dueAt, defaultDueAt);
  assert.equal((await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', { ...payload, dueAt: new Date(Date.now() + 86400000).toISOString() })).status, 409);
});

test('assignment atomically creates one unread member notification and chat message on concurrent retries', async () => {
  const payload = { title: 'Prepare the bridal bouquet', tenantId: weddingA.id, clientTaskId: randomUUID(), dueAt: '2030-10-27T15:00:00+05:00' };
  const results = await Promise.all([request(ownerA, `/${staffA[1].id}/tasks`, 'POST', payload), request(ownerA, `/${staffA[1].id}/tasks`, 'POST', payload)]);
  assert.ok(results.every(r => r.status === 201)); assert.equal(results[0].body.id, results[1].body.id);
  const task = results[0].body;
  assert.equal(task.dueAt, '2030-10-27T10:00:00.000Z');
  const notices = await db.query('SELECT * FROM platform_notifications WHERE "dedupeKey"=$1', ['team-task-assigned:' + task.id]);
  assert.equal(notices.length, 1); assert.equal(notices[0].userId, staffA[1].id); assert.equal(notices[0].type, 'task_assigned'); assert.equal(notices[0].readAt, null);
  for (const text of [payload.title, weddingA.name, ownerA.fullName, '27 Oct 2030', '10:00 UTC']) assert.ok(notices[0].body.includes(text));
  const messages = await db.getRepository(TeamMessageEntity).findBy({ senderId: ownerA.id, recipientId: staffA[1].id, body: notices[0].body });
  assert.equal(messages.length, 1); assert.equal(messages[0].readAt, null);
  assert.ok((await request(staffA[1], `/${ownerA.id}/messages`)).body.messages.some(m => m.id === messages[0].id));
  const { NotificationsService } = require('../dist/platform/notifications/notifications.service');
  const inbox = app.get(NotificationsService);
  assert.ok((await inbox.inbox(staffA[1].id)).items.some(n => n.id === notices[0].id));
  for (const unrelated of [ownerA, ownerB, staffB, staffA[2]]) {
    assert.ok(!(await inbox.inbox(unrelated.id)).items.some(n => n.id === notices[0].id));
    await assert.rejects(() => inbox.markRead(unrelated.id, notices[0].id), { status: 404 });
  }
});

test('assignment notification failure rolls back task and chat, then retries once', async () => {
  const payload = { title: 'Assignment notification rollback', clientTaskId: randomUUID() };
  await db.query("ALTER TABLE platform_notifications ADD CONSTRAINT test_assignment_failure CHECK (type <> 'task_assigned') NOT VALID");
  try {
    assert.equal((await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', payload)).status, 500);
    assert.equal((await db.query('SELECT count(*)::int AS count FROM team_tasks WHERE "clientTaskId"=$1', [payload.clientTaskId]))[0].count, 0);
    assert.equal((await db.query('SELECT count(*)::int AS count FROM team_messages WHERE body LIKE $1', ['%Assignment notification rollback%']))[0].count, 0);
  } finally { await db.query('ALTER TABLE platform_notifications DROP CONSTRAINT test_assignment_failure'); }
  const created = await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', payload);
  assert.equal(created.status, 201);
  assert.equal((await db.query('SELECT count(*)::int AS count FROM platform_notifications WHERE "dedupeKey"=$1', ['team-task-assigned:' + created.body.id]))[0].count, 1);
});

test('assignment chat failure rolls back task and notification', async () => {
  const payload = { title: 'Assignment chat rollback', clientTaskId: randomUUID() };
  await db.query("ALTER TABLE team_messages ADD CONSTRAINT test_assignment_chat_failure CHECK (body NOT LIKE '%Assignment chat rollback%') NOT VALID");
  try {
    assert.equal((await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', payload)).status, 500);
    assert.equal((await db.query('SELECT count(*)::int AS count FROM team_tasks WHERE "clientTaskId"=$1', [payload.clientTaskId]))[0].count, 0);
    assert.equal((await db.query("SELECT count(*)::int AS count FROM platform_notifications WHERE body LIKE '%Assignment chat rollback%'"))[0].count, 0);
  } finally { await db.query('ALTER TABLE team_messages DROP CONSTRAINT test_assignment_chat_failure'); }
  assert.equal((await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', payload)).status, 201);
});

async function deadlineWorker() {
  const { TaskDeadlineService } = require('../dist/platform/team-chat/task-deadline.service');
  const { TeamTaskEntity } = require('../dist/platform/team-chat/team-task.entity');
  const { NotificationsService } = require('../dist/platform/notifications/notifications.service');
  return new TaskDeadlineService(db.getRepository(TeamTaskEntity), app.get(NotificationsService));
}
const overdueNotices = id => db.query('SELECT * FROM platform_notifications WHERE "dedupeKey"=$1', ['team-task-overdue:' + id]);

test('deadline alerts go only to assignee and organizer, not early, and are duplicate safe across workers/restarts', async () => {
  const dueAt = new Date(Date.now() + 3600000).toISOString();
  const created = (await request(ownerA, `/${staffA[2].id}/tasks`, 'POST', { title: 'Arrange ceremony flowers', clientTaskId: randomUUID(), dueAt })).body;
  const first = await deadlineWorker(), second = await deadlineWorker();
  await first.sweep(new Date(new Date(dueAt).getTime() - 1));
  assert.equal((await overdueNotices(created.id)).length, 0);
  const after = new Date(new Date(dueAt).getTime() + 1);
  await Promise.all([first.sweep(after), second.sweep(after)]);
  const rows = await overdueNotices(created.id);
  assert.equal(rows.length, 2); assert.deepEqual(new Set(rows.map(n => n.userId)), new Set([ownerA.id, staffA[2].id]));
  assert.ok(rows.every(n => n.type === 'task_overdue' && n.tenantId === weddingA.id && n.body.includes(created.title) && n.body.includes(weddingA.name) && n.body.includes('UTC')));
  assert.ok((await db.query('SELECT "overdueNotifiedAt" FROM team_tasks WHERE id=$1', [created.id]))[0].overdueNotifiedAt);
  await (await deadlineWorker()).sweep(after);
  assert.equal((await overdueNotices(created.id)).length, 2);
});

test('on-time completions and legacy tasks without deadlines never generate overdue alerts', async () => {
  const dueAt = new Date(Date.now() + 3600000).toISOString();
  const created = (await request(ownerA, `/${staffA[3].id}/tasks`, 'POST', { title: 'Complete before deadline', clientTaskId: randomUUID(), dueAt })).body;
  assert.equal((await request(staffA[3], `/${ownerA.id}/tasks/${created.id}/complete`, 'POST')).status, 201);
  const legacyId = randomUUID();
  await db.query('INSERT INTO team_tasks (id,"organizationId","organizerId","assigneeId","clientTaskId",title) VALUES ($1,$2,$3,$4,$5,$6)', [legacyId, orgA.id, ownerA.id, staffA[3].id, randomUUID(), 'Existing legacy task']);
  await (await deadlineWorker()).sweep(new Date(new Date(dueAt).getTime() + 1));
  assert.equal((await overdueNotices(created.id)).length, 0); assert.equal((await overdueNotices(legacyId)).length, 0);
});

test('late completion between deadline and worker sweep still reports the missed deadline', async () => {
  const task = (await request(ownerA, `/${staffA[4].id}/tasks`, 'POST', { title: 'Finish after deadline', clientTaskId: randomUUID() })).body;
  const dueAt = new Date(Date.now() - 60000);
  await db.query('UPDATE team_tasks SET "dueAt"=$1 WHERE id=$2', [dueAt, task.id]);
  assert.equal((await request(staffA[4], `/${ownerA.id}/tasks/${task.id}/complete`, 'POST')).status, 201);
  await (await deadlineWorker()).sweep();
  const rows = await overdueNotices(task.id);
  assert.equal(rows.length, 2); assert.ok(rows.every(n => n.body.includes('after its deadline')));
});

test('failed overdue delivery rolls back both recipients and marker and is recovered by the next sweep', async () => {
  const task = (await request(ownerA, `/${staffA[5].id}/tasks`, 'POST', { title: 'Retry overdue alert', clientTaskId: randomUUID() })).body;
  await db.query(`UPDATE team_tasks SET "dueAt"=now()-interval '1 minute' WHERE id=$1`, [task.id]);
  // Fail only the second recipient to verify the first insert rolls back too.
  await db.query(`ALTER TABLE platform_notifications ADD CONSTRAINT test_overdue_failure CHECK (type <> 'task_overdue' OR "userId" <> '${ownerA.id}') NOT VALID`);
  try {
    await (await deadlineWorker()).sweep();
    assert.equal((await overdueNotices(task.id)).length, 0);
    assert.equal((await db.query('SELECT "overdueNotifiedAt" FROM team_tasks WHERE id=$1', [task.id]))[0].overdueNotifiedAt, null);
  } finally { await db.query('ALTER TABLE platform_notifications DROP CONSTRAINT test_overdue_failure'); }
  await (await deadlineWorker()).sweep();
  assert.equal((await overdueNotices(task.id)).length, 2);
});


test('a lost assignment response can be retried after its deadline without duplicating side effects', async () => {
  const payload = { title: 'Retry after deadline', clientTaskId: randomUUID(), dueAt: new Date(Date.now() + 1500).toISOString() };
  const first = await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', payload);
  assert.equal(first.status, 201);
  await new Promise(resolve => setTimeout(resolve, 1600));
  const retry = await request(ownerA, `/${staffA[0].id}/tasks`, 'POST', payload);
  assert.equal(retry.status, 201); assert.equal(retry.body.id, first.body.id);
  assert.equal((await db.query('SELECT count(*)::int AS count FROM platform_notifications WHERE "dedupeKey"=$1', ['team-task-assigned:' + first.body.id]))[0].count, 1);
});


test('only the main organizer can create, update or delete chat groups; staff and outsiders are forbidden', async () => {
  const chosenIds = [staffA[0].id, staffA[2].id, staffA[4].id];
  // Staff member cannot create a group
  assert.equal((await request(staffA[0], '/groups', 'POST', { name: 'Staff Attempt', memberIds: chosenIds })).status, 403);
  // Couple cannot create or list groups
  assert.equal((await request(couple, '/groups', 'POST', { name: 'Couple Attempt', memberIds: chosenIds })).status, 403);
  assert.equal((await request(couple, '/groups')).status, 403);
  assert.equal((await request(null, '/groups')).status, 401);

  // Main organizer cannot include members from another organization or empty member list
  assert.equal((await request(ownerA, '/groups', 'POST', { name: 'Foreign Member', memberIds: [staffA[0].id, staffB.id] })).status, 404);
  assert.equal((await request(ownerA, '/groups', 'POST', { name: 'Empty Group', memberIds: [] })).status, 400);
  assert.equal((await request(ownerA, '/groups', 'POST', { name: '   ', memberIds: chosenIds })).status, 400);

  // Main organizer creates a group with 3 chosen members
  const created = await request(ownerA, '/groups', 'POST', { name: 'Ceremony Coordination', memberIds: chosenIds });
  assert.equal(created.status, 201);
  assert.equal(created.body.name, 'Ceremony Coordination');
  assert.equal(created.body.organizerId, ownerA.id);
  assert.equal(created.body.memberCount, 4); // organizer + 3 chosen members
  assert.deepEqual(
    created.body.members.map(m => m.id).sort(),
    [ownerA.id, ...chosenIds].sort(),
  );

  // Staff cannot update or delete the group (whether member or non-member)
  assert.equal((await request(staffA[0], `/groups/${created.body.id}`, 'PATCH', { name: 'Renamed by staff' })).status, 403);
  assert.equal((await request(staffA[1], `/groups/${created.body.id}`, 'PATCH', { name: 'Renamed by non-member staff' })).status, 403);
  assert.equal((await request(staffA[0], `/groups/${created.body.id}`, 'DELETE')).status, 403);
  // Another organization's owner cannot update or delete the group
  await db.getRepository(OrganizationEntity).update(orgB.id, { status: TenantStatus.Active });
  assert.equal((await request(ownerB, `/groups/${created.body.id}`, 'PATCH', { name: 'Hijacked' })).status, 404);
  assert.equal((await request(ownerB, `/groups/${created.body.id}`, 'DELETE')).status, 404);
});

test('group chat visibility, messaging, unread counts and member updates work only for group members', async () => {
  const group = (await request(ownerA, '/groups', 'POST', {
    name: 'VIP Decor & Photo Team',
    memberIds: [staffA[0].id, staffA[1].id],
  })).body;

  // Included staff see the group; excluded staff and other organizations do not
  const staff0Groups = (await request(staffA[0], '/groups')).body;
  assert.ok(staff0Groups.some(g => g.id === group.id));
  const staff3Groups = (await request(staffA[3], '/groups')).body;
  assert.ok(!staff3Groups.some(g => g.id === group.id));
  assert.equal((await request(staffA[3], `/groups/${group.id}/messages`)).status, 404);
  assert.equal((await request(staffA[3], `/groups/${group.id}/messages`, 'POST', { body: 'Let me in', clientMessageId: randomUUID() })).status, 404);

  // Organizer and included members can exchange messages in the group
  const msg1Id = randomUUID();
  const [msg1, msg1Retry] = await Promise.all([
    request(ownerA, `/groups/${group.id}/messages`, 'POST', { body: 'Welcome to the group!', clientMessageId: msg1Id }),
    request(ownerA, `/groups/${group.id}/messages`, 'POST', { body: 'Welcome to the group!', clientMessageId: msg1Id }),
  ]);
  assert.equal(msg1.status, 201);
  assert.equal(msg1Retry.status, 201);
  assert.equal(msg1.body.id, msg1Retry.body.id);
  assert.equal(msg1.body.senderName, ownerA.fullName);

  // Unread count is 1 for staffA[0] and staffA[1], 0 for sender ownerA
  assert.equal((await request(ownerA, '/groups')).body.find(g => g.id === group.id).unreadCount, 0);
  assert.equal((await request(staffA[0], '/groups')).body.find(g => g.id === group.id).unreadCount, 1);

  // staffA[0] replies in the group
  const msg2 = await request(staffA[0], `/groups/${group.id}/messages`, 'POST', { body: 'Stage flowers are ready.', clientMessageId: randomUUID() });
  assert.equal(msg2.status, 201);

  // Mark read for staffA[1]
  assert.equal((await request(staffA[1], `/groups/${group.id}/ groups`)).status, 404);
  const history = await request(staffA[1], `/groups/${group.id}/messages`);
  assert.equal(history.status, 200);
  assert.equal(history.body.messages.length, 2);
  assert.equal((await request(staffA[1], `/groups/${group.id}/read`, 'POST', { throughId: msg2.body.id })).status, 201);
  assert.equal((await request(staffA[1], '/groups')).body.find(g => g.id === group.id).unreadCount, 0);

  // Main organizer updates the group to add staffA[3] and remove staffA[1], or even keep just 1 member
  const updated = await request(ownerA, `/groups/${group.id}`, 'PATCH', {
    name: 'Focused Photo Group',
    memberIds: [staffA[0].id, staffA[3].id],
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.name, 'Focused Photo Group');
  assert.equal((await request(staffA[1], `/groups/${group.id}/messages`)).status, 404);
  assert.equal((await request(staffA[3], `/groups/${group.id}/messages`)).status, 200);

  // Main organizer deletes the group
  const deleted = await request(ownerA, `/groups/${group.id}`, 'DELETE');
  assert.equal(deleted.status, 200);
  assert.equal(deleted.body.deleted, true);
  assert.equal((await request(ownerA, `/groups/${group.id}/messages`)).status, 404);
});


test('super admin and support team appear by default in every organizer chat and see all organizers in their own chat', async () => {
  await db.getRepository(OrganizationEntity).update(orgB.id, { status: TenantStatus.Active });
  const superAdmin = await account(null, PlatformRole.SuperAdmin, { fullName: 'Super Admin' });
  const supportTeam = await account(null, PlatformRole.Support, { fullName: 'Support Team' });

  // Newly created organizer immediately has Super Admin & Support Team pinned in contacts even with 0 staff
  const orgC = await db.getRepository(OrganizationEntity).save({ name: 'Brand New Organizer Agency', slug: randomUUID(), ownerUserId: randomUUID() });
  const ownerC = await account(orgC.id, PlatformRole.OrganizerOwner, { id: orgC.ownerUserId, fullName: 'New Organizer C' });

  const ownerCContacts = await request(ownerC, '/contacts');
  assert.equal(ownerCContacts.status, 200);
  assert.equal(ownerCContacts.body.length, 2);
  assert.equal(ownerCContacts.body[0].id, superAdmin.id);
  assert.equal(ownerCContacts.body[0].pinned, true);
  assert.equal(ownerCContacts.body[1].id, supportTeam.id);
  assert.equal(ownerCContacts.body[1].pinned, true);

  // Staff members do NOT see Super Admin or Support Team and cannot message them
  const staffContacts = await request(staffA[0], '/contacts');
  assert.deepEqual(staffContacts.body.map(c => c.id), [ownerA.id]);
  assert.equal((await send(staffA[0], superAdmin, 'Staff to Super Admin')).status, 404);
  assert.equal((await send(staffA[0], supportTeam, 'Staff to Support Team')).status, 404);

  // Super Admin and Support Team see all active main organizers (ownerA, ownerB, ownerC)
  for (const deskUser of [superAdmin, supportTeam]) {
    const deskContacts = await request(deskUser, '/contacts');
    assert.equal(deskContacts.status, 200);
    for (const orgOwner of [ownerA, ownerB, ownerC]) {
      const match = deskContacts.body.find(c => c.id === orgOwner.id);
      assert.ok(match, `Expected ${deskUser.fullName} to see ${orgOwner.fullName}`);
      assert.ok(match.organizationName);
    }
  }

  // Organizer chats with Super Admin and Support Team; each thread is isolated per organizer
  const toSuper = await send(ownerC, superAdmin, 'Hello Super Admin, I just created my organizer profile!');
  assert.equal(toSuper.status, 201);
  const fromSuper = await send(superAdmin, ownerC, 'Welcome aboard! Let me know if you need anything.');
  assert.equal(fromSuper.status, 201);

  const toSupport = await send(ownerC, supportTeam, 'Hi Support Team, can you help me with my first wedding setup?');
  assert.equal(toSupport.status, 201);
  const fromSupport = await send(supportTeam, ownerC, 'Happy to help! Here are the steps.');
  assert.equal(fromSupport.status, 201);

  // Verify ownerA cannot see ownerC's messages with Super Admin or Support Team
  const ownerASuperHistory = await request(ownerA, `/${superAdmin.id}/messages`);
  assert.equal(ownerASuperHistory.status, 200);
  assert.equal(ownerASuperHistory.body.messages.length, 0);

  const ownerCSuperHistory = await request(ownerC, `/${superAdmin.id}/messages`);
  assert.equal(ownerCSuperHistory.status, 200);
  assert.equal(ownerCSuperHistory.body.messages.length, 2);
});

test('group tasks can be assigned by organizer, and completing a group task posts a group message and notifies all group members including organizer', async () => {
  const group = (await request(ownerA, '/groups', 'POST', {
    name: 'Catering & Stage Group',
    memberIds: [staffA[0].id, staffA[1].id],
  })).body;

  // Staff cannot assign a group task; non-member cannot view group tasks
  assert.equal(
    (await request(staffA[0], `/groups/${group.id}/tasks`, 'POST', {
      title: 'Staff trying to assign',
      clientTaskId: randomUUID(),
      tenantId: weddingA.id,
      dueAt: defaultDueAt,
    })).status,
    403,
  );
  assert.equal((await request(staffA[3], `/groups/${group.id}/tasks`)).status, 404);

  // Main organizer assigns a task to the group
  const clientTaskId = randomUUID();
  const [createdTask, retryTask] = await Promise.all([
    request(ownerA, `/groups/${group.id}/tasks`, 'POST', {
      title: 'Finalize stage lighting and floral arch',
      clientTaskId,
      tenantId: weddingA.id,
      dueAt: defaultDueAt,
    }),
    request(ownerA, `/groups/${group.id}/tasks`, 'POST', {
      title: 'Finalize stage lighting and floral arch',
      clientTaskId,
      tenantId: weddingA.id,
      dueAt: defaultDueAt,
    }),
  ]);
  assert.equal(createdTask.status, 201);
  assert.equal(retryTask.status, 201);
  assert.equal(createdTask.body.id, retryTask.body.id);
  assert.equal(createdTask.body.title, 'Finalize stage lighting and floral arch');
  assert.equal(createdTask.body.weddingName, weddingA.name);
  assert.equal(createdTask.body.completedAt, null);

  // Group members and organizer can list the group tasks
  const listForMember = await request(staffA[0], `/groups/${group.id}/tasks`);
  assert.equal(listForMember.status, 200);
  assert.equal(listForMember.body.length, 1);
  assert.equal(listForMember.body[0].id, createdTask.body.id);

  // Non-member cannot complete the group task
  assert.equal((await request(staffA[3], `/groups/${group.id}/tasks/${createdTask.body.id}/complete`, 'POST')).status, 404);

  // Group member completes the group task
  const completed = await request(staffA[0], `/groups/${group.id}/tasks/${createdTask.body.id}/complete`, 'POST');
  assert.equal(completed.status, 201);
  assert.ok(completed.body.completedAt);
  assert.equal(completed.body.completedByUserId, staffA[0].id);
  assert.equal(completed.body.completedByName, staffA[0].fullName);

  // Automatic messages were posted into the group chat (assignment + completion)
  const groupMessages = await request(ownerA, `/groups/${group.id}/messages`);
  assert.equal(groupMessages.status, 200);
  assert.equal(groupMessages.body.messages.length, 2);
  assert.match(groupMessages.body.messages[0].body, /assigned group task "Finalize stage lighting and floral arch"/);
  assert.match(groupMessages.body.messages[1].body, /completed group task "Finalize stage lighting and floral arch"/);

  // Notifications for task completion were delivered to all group members INCLUDING the organizer (ownerA, staffA[0], staffA[1]), and NOT non-member staffA[3]
  const notifRows = await db.query(
    'SELECT "userId", type, title, body FROM platform_notifications WHERE "dedupeKey" = $1',
    [`group-task-completed:${createdTask.body.id}`],
  );
  assert.deepEqual(
    notifRows.map(r => r.userId).sort(),
    [ownerA.id, staffA[0].id, staffA[1].id].sort(),
  );
  assert.ok(!notifRows.some(r => r.userId === staffA[3].id));
});
