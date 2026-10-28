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
const { WorkspaceThemeModule } = require('../dist/platform/workspace-theme/workspace-theme.module');
const { WorkspaceThemeEntity } = require('../dist/platform/workspace-theme/workspace-theme.entity');
const { ensureWorkspaceThemeSchema } = require('../dist/platform/workspace-theme/workspace-theme.schema');
const { PlatformUserEntity, OrganizationEntity } = require('../dist/platform/entities');
const { PlatformRole, TenantStatus } = require('../dist/platform/platform.enums');
const schema = 'wedding_theme_test_' + randomUUID().replaceAll('-', '');
const colors = { background: '#F9F1F3', surface: '#FFFFFF', sidebar: '#432A36', header: '#FFF9FC', accent: '#914A6A' };
let bootstrap, app, db, jwt, url, ownerA, ownerB, staff, couple, admin, orgA, orgB;
async function user(role, organizationId) {
 const row = await db.getRepository(PlatformUserEntity).save({ email: randomUUID()+'@example.invalid', fullName:'Theme test account', passwordHash:'not-a-login', role, organizationId });
 return { ...row, token: await jwt.signAsync({ sub:row.id, typ:'platform', tokenVersion:row.tokenVersion }) };
}
async function request(who, method='GET', body, suffix='') {
 const response = await fetch(url+suffix,{ method, headers:{'Content-Type':'application/json',...(who?{Authorization:'Bearer '+who.token}:{})},...(body?{body:JSON.stringify(body)}:{}) });
 return { status:response.status, body:await response.json(), cache:response.headers.get('cache-control') };
}
before(async()=>{
 try { process.loadEnvFile('.env'); } catch {}
 const connection = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
 assert.ok(connection && ['localhost','127.0.0.1','[::1]'].includes(new URL(connection).hostname),'Use a local test database');
 bootstrap = new DataSource({ type:'postgres',url:connection }); await bootstrap.initialize(); await bootstrap.query(`CREATE SCHEMA "${schema}"`);
 class TestApp {}
 Module({imports:[ConfigModule.forRoot({isGlobal:true,ignoreEnvFile:true}),TypeOrmModule.forRoot({type:'postgres',url:connection,schema,extra:{options:`-c search_path=${schema},public`},autoLoadEntities:true,synchronize:true}),WorkspaceThemeModule]})(TestApp);
 app=await NestFactory.create(TestApp,{logger:false});app.setGlobalPrefix('api');app.useGlobalPipes(new ValidationPipe({whitelist:true,transform:true}));await app.listen(0,'127.0.0.1');url=(await app.getUrl())+'/api/platform/workspace-theme';db=app.get(DataSource);jwt=app.get(JwtService);
 await ensureWorkspaceThemeSchema(db);await ensureWorkspaceThemeSchema(db);
 orgA=await db.getRepository(OrganizationEntity).save({name:'Theme agency A',slug:randomUUID(),ownerUserId:randomUUID()});
 orgB=await db.getRepository(OrganizationEntity).save({name:'Theme agency B',slug:randomUUID(),ownerUserId:randomUUID()});
 ownerA=await user(PlatformRole.OrganizerOwner,orgA.id);ownerB=await user(PlatformRole.OrganizerOwner,orgB.id);
 await db.getRepository(OrganizationEntity).update(orgA.id,{ownerUserId:ownerA.id});await db.getRepository(OrganizationEntity).update(orgB.id,{ownerUserId:ownerB.id});
 staff=await user(PlatformRole.OrganizerStaff,orgA.id);couple=await user(PlatformRole.Owner,null);admin=await user(PlatformRole.SuperAdmin,null);
});
after(async()=>{if(app)await app.close();if(bootstrap?.isInitialized){assert.match(schema,/^wedding_theme_test_[a-f0-9]+$/);await bootstrap.query(`DROP SCHEMA "${schema}" CASCADE`);await bootstrap.destroy()}});

test('only active organizer owners can read, save or reset their dashboard colors',async()=>{
 for(const who of [null,staff,couple,admin]) for(const method of ['GET','PATCH','DELETE']) assert.equal((await request(who,method,method==='PATCH'?{colors}:undefined)).status,who?403:401);
 const original=await request(ownerA);assert.equal(original.status,200);assert.equal(original.body.colors,null);assert.match(original.cache,/no-store/);
});
test('colors persist per account and another organizer sees only their own original colors',async()=>{
 const saved=await request(ownerA,'PATCH',{colors});assert.equal(saved.status,200);assert.equal(saved.body.colors.accent,'#914a6a');
 assert.deepEqual((await request(ownerA)).body,saved.body);assert.equal((await request(ownerB)).body.colors,null);
 assert.equal(await db.getRepository(WorkspaceThemeEntity).count(),1);assert.equal((await db.getRepository(WorkspaceThemeEntity).findOneBy({userId:ownerA.id})).colors.accent,'#914a6a');
});
test('forged user or organization IDs cannot change the account targeted by a save or read',async()=>{
 const changed={...colors,accent:'#123456'};
 const saved=await request(ownerA,'PATCH',{colors:changed,userId:ownerB.id,organizationId:orgB.id});assert.equal(saved.status,200);
 assert.equal((await request(ownerB)).body.colors,null);assert.equal((await request(ownerA,'GET',undefined,'?userId='+ownerB.id)).body.colors.accent,'#123456');
 assert.equal((await request(ownerA,'GET',undefined,'/'+ownerB.id)).status,404);
});
test('rejects invalid colors, arbitrary CSS, unknown tokens, missing fields and malformed payloads without overwriting preferences',async()=>{
 const previous=(await request(ownerA)).body;
 for(const value of [null,[],{}, {...colors,accent:'red'}, {...colors,accent:'#fff'}, {...colors,accent:'#000000; background:url(https://example.invalid)'},{...colors,accent:123},{...colors,background:{color:'#ffffff'}},{...colors,other:'#000000'}]){
  assert.equal((await request(ownerA,'PATCH',{colors:value})).status,400);assert.deepEqual((await request(ownerA)).body,previous);
 }
 assert.equal((await request(ownerA,'PATCH',{})).status,400);
});
test('restoring original colors resets only the signed-in organizer',async()=>{
 await request(ownerB,'PATCH',{colors:{...colors,accent:'#654321'}});
 assert.deepEqual((await request(ownerA,'DELETE')).body,{colors:null});assert.equal((await request(ownerA)).body.colors,null);
 assert.equal((await request(ownerB)).body.colors.accent,'#654321');assert.deepEqual((await request(ownerA,'DELETE')).body,{colors:null});
});
test('revoked account, suspended organization and changed ownership cannot update preferences',async()=>{
 const organizations=db.getRepository(OrganizationEntity),users=db.getRepository(PlatformUserEntity);
 await organizations.update(orgA.id,{status:TenantStatus.Suspended});
 for(const method of ['GET','PATCH','DELETE'])assert.equal((await request(ownerA,method,method==='PATCH'?{colors}:undefined)).status,403);
 await organizations.update(orgA.id,{status:TenantStatus.Active,ownerUserId:randomUUID()});assert.equal((await request(ownerA,'PATCH',{colors})).status,403);
 await organizations.update(orgA.id,{ownerUserId:ownerA.id});await users.update(ownerA.id,{active:false});assert.equal((await request(ownerA,'PATCH',{colors})).status,401);
 await users.update(ownerA.id,{active:true,role:PlatformRole.OrganizerStaff});assert.equal((await request(ownerA,'PATCH',{colors})).status,403);
});

test('organizer dashboard on-page design is editable only by the signed-in organizer owner and isolated from everyone else', async () => {
  const users = db.getRepository(PlatformUserEntity);
  await users.update(ownerA.id, { active: true, role: PlatformRole.OrganizerOwner });
  for (const who of [null, staff, couple, admin]) {
    for (const method of ['GET', 'PATCH', 'DELETE']) {
      assert.equal((await request(who, method, method === 'PATCH' ? { content: { texts: {}, images: {}, styles: {} } } : undefined, '/design')).status, who ? 403 : 401);
    }
  }
  const content = {
    texts: { t_1234abcd: 'My custom organizer heading' },
    images: { i_1234abcd: `/uploads/1700000000000-${randomUUID()}-org-${ownerA.id}.webp` },
    styles: { page: { background: '#f5efe6', button: '#4f6d5a' } },
    layout: { g_1234abcd: ['b_87654321', 'b_1234abcd'] },
  };
  const saved = await request(ownerA, 'PATCH', { content }, '/design');
  assert.equal(saved.status, 200);
  assert.equal(saved.body.userId, ownerA.id);
  assert.deepEqual(saved.body.design, content);
  assert.deepEqual((await request(ownerA, 'GET', undefined, '/design')).body.design, content);
  assert.deepEqual((await request(ownerB, 'GET', undefined, '/design')).body.design, { texts: {}, images: {}, styles: {} });
  // Organizer B cannot use Organizer A's uploaded image
  assert.equal((await request(ownerB, 'PATCH', { content }, '/design')).status, 400);
  // Resetting Organizer A's design leaves Organizer B's colors untouched
  const reset = await request(ownerA, 'DELETE', undefined, '/design');
  assert.equal(reset.status, 200);
  assert.deepEqual(reset.body.design, { texts: {}, images: {}, styles: {} });
  assert.equal((await request(ownerB)).body.colors.accent, '#654321');
});
