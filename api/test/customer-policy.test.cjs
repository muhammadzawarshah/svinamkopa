require('reflect-metadata');
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {mkdtemp,mkdir,writeFile,readFile,rm}=require('node:fs/promises');
const {tmpdir}=require('node:os');
const path=require('node:path');
const {PassThrough}=require('node:stream');
const {DataSource}=require('typeorm');
const {JwtService}=require('@nestjs/jwt');
const {TenantEntity,PlanEntity,SubscriptionEntity,PlatformUserEntity,OrganizationEntity,TenantMemberEntity}=require('../dist/platform/entities');
const {WeddingConfigEntity}=require('../dist/database/entities');
const {SubscriptionsService}=require('../dist/platform/billing/subscriptions.service');
const {StorageService}=require('../dist/platform/customer-data/storage.service');
const {WeddingDateService,canonicalDate}=require('../dist/platform/customer-data/wedding-date.service');
const {CustomerDataService}=require('../dist/platform/customer-data/customer-data.service');
const {MembershipService}=require('../dist/platform/tenancy/membership.service');
const {ChunkedUploadService}=require('../dist/modules/uploads/chunked-upload.service');
const {ensureCustomerDataSchema}=require('../dist/platform/customer-data/schema');
const {DATA_TABLES,mediaUrls,redactData,localMedia}=require('../dist/platform/customer-data/data-files');
const {TRIAL_DAYS}=require('../dist/platform/platform.enums');
const initialCwd=process.cwd();
const schema='wedding_policy_test_'+randomUUID().replaceAll('-','');
let bootstrap,db,storage,dates,subscriptions,downloads,filesRoot;
const jwt=new JwtService({secret:'isolated-test-secret-not-a-production-credential'});
before(async()=>{
 try{process.loadEnvFile(path.join(initialCwd,'.env'));}catch{}
 const url=process.env.TEST_DATABASE_URL||process.env.DATABASE_URL||'postgres://wedding:wedding@localhost:5432/wedding';
 assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname),'Tests require a local database. Set TEST_DATABASE_URL.');
 bootstrap=new DataSource({type:'postgres',url});await bootstrap.initialize();
 await bootstrap.query(`CREATE SCHEMA "${schema}"`);
 db=new DataSource({type:'postgres',url,schema,extra:{options:`-c search_path=${schema},public`},entities:[TenantEntity,WeddingConfigEntity,PlanEntity,SubscriptionEntity,PlatformUserEntity,OrganizationEntity,TenantMemberEntity],synchronize:true});
 await db.initialize();
 for(const table of DATA_TABLES)if(table!=='wedding_config')await db.query(`CREATE TABLE "${table}" (id uuid PRIMARY KEY,"tenantId" uuid NOT NULL,"mediaUrl" text,"fileUrl" text,"voice_note_url" text,caption text,"ip" text)`);
 await ensureCustomerDataSchema(db);
 subscriptions=new SubscriptionsService(db.getRepository(PlanEntity),db.getRepository(SubscriptionEntity));
 storage=new StorageService(db,subscriptions,{checkStorage:async()=>undefined});dates=new WeddingDateService(db);
 const membership=new MembershipService(db.getRepository(TenantMemberEntity),db.getRepository(TenantEntity),db.getRepository(OrganizationEntity));
 downloads=new CustomerDataService(db,jwt,membership,storage);
 await db.getRepository(PlanEntity).save({key:'complete',name:'Complete',storageLimitBytes:100,trialStorageLimitBytes:100});
 filesRoot=await mkdtemp(path.join(tmpdir(),'wedding-policy-files-'));await mkdir(path.join(filesRoot,'uploads'));process.chdir(filesRoot);
});
after(async()=>{
 process.chdir(initialCwd);
 if(db?.isInitialized)await db.destroy();
 if(bootstrap?.isInitialized){assert.match(schema,/^wedding_policy_test_[a-f0-9]+$/);await bootstrap.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);await bootstrap.destroy();}
 if(filesRoot){assert.ok(path.resolve(filesRoot).startsWith(path.resolve(tmpdir())+path.sep+'wedding-policy-files-'));await rm(filesRoot,{recursive:true,force:true});}
});
async function tenant(){const row=await db.getRepository(TenantEntity).save({name:'Test Couple',slug:randomUUID(),weddingDate:'2027-01-10'});await subscriptions.startTrial(row.id);return row;}
async function owner(tenantId){const user=await db.getRepository(PlatformUserEntity).save({email:randomUUID()+'@example.test',passwordHash:'not-real',fullName:'Test Owner',role:'owner',tenantId,tokenVersion:0});return {...user,organizationId:null};}
async function ticketFor(user,id){const result=await downloads.downloadLink(user,id);return new URL(result.path,'http://localhost').searchParams.get('ticket');}

test('new trial lasts exactly two days and old trial expiries are untouched',async()=>{
 const t=await tenant();const row=await subscriptions.current(t.id);assert.equal(TRIAL_DAYS,2);assert.ok(Math.abs(row.expiresAt-row.startedAt-172800000)<100);
 const oldDate=new Date(Date.now()+14*86400000);await db.getRepository(SubscriptionEntity).update(row.id,{expiresAt:oldDate});
 assert.equal((await subscriptions.entitlement(t.id)).expiresAt,oldDate.toISOString());
});
test('date changes preserve IDs/content/subscriptions and alert once; same-date edits do not alert',async()=>{
 const t=await tenant();const config=await db.getRepository(WeddingConfigEntity).save({tenantId:t.id,brideName:'Test',groomName:'Couple',weddingDate:'2027-01-10',venueName:'Keep venue'});
 const eventId=randomUUID();await db.query('INSERT INTO events(id,"tenantId",caption) VALUES ($1,$2,$3)',[eventId,t.id,'Keep event']);const beforeSub=await subscriptions.current(t.id);
 await dates.update(t.id,{weddingDate:'2027-02-11'});
 const updated=await db.getRepository(WeddingConfigEntity).findOneBy({tenantId:t.id});assert.equal(updated.id,config.id);assert.equal(updated.venueName,'Keep venue');assert.equal(updated.weddingDate,'2027-02-11');
 assert.equal((await db.query('SELECT id FROM events WHERE "tenantId"=$1',[t.id]))[0].id,eventId);assert.equal((await subscriptions.current(t.id)).expiresAt.toISOString(),beforeSub.expiresAt.toISOString());
 await dates.update(t.id,{}, {weddingDate:'2027-02-11',venueName:'New venue'});
 let alerts=await db.query('SELECT * FROM wedding_date_alerts WHERE "tenantId"=$1',[t.id]);assert.equal(alerts.length,1);assert.equal(alerts[0].oldDate,'2027-01-10');
 const read=await dates.acknowledge(alerts[0].id);assert.ok(read.readAt);assert.equal(read.id,alerts[0].id);
 await assert.rejects(()=>dates.update(t.id,{weddingDate:'2027-02-30'}));assert.equal((await db.getRepository(TenantEntity).findOneBy({id:t.id})).weddingDate,'2027-02-11');
});
test('two concurrent uploads cannot overrun a storage cap; retry is idempotent',async()=>{
 const t=await tenant();await storage.summary(t.id);
 const results=await Promise.allSettled([storage.reserve(t.id,'upload-a',60),storage.reserve(t.id,'upload-b',60)]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal((await storage.summary(t.id)).usedBytes,60);
 const key=results[0].status==='fulfilled'?'upload-a':'upload-b';await storage.reserve(t.id,key,60);assert.equal((await storage.summary(t.id)).usedBytes,60);
 await storage.reserve(t.id,'exact-boundary',40);await assert.rejects(()=>storage.reserve(t.id,'over',1));
});
test('pending uploads count against quota and completion does not double-count',async()=>{
 const t=await tenant();await storage.reserve(t.id,'chunk:test',70,true);assert.equal((await storage.summary(t.id)).reservedBytes,70);
 await assert.rejects(()=>storage.reserve(t.id,'too-large',31));await storage.complete(t.id,'chunk:test','/uploads/chunk-test.mp4',70);
 await storage.complete(t.id,'chunk:test','/uploads/chunk-test.mp4',70);const summary=await storage.summary(t.id);assert.equal(summary.usedBytes,70);assert.equal(summary.reservedBytes,0);
});
test('undecided caps are explicit; a later zero cap preserves stored data',async()=>{
 await db.getRepository(PlanEntity).update({key:'complete'},{trialStorageLimitBytes:null});
 const t=await tenant();await storage.reserve(t.id,'existing',200);let summary=await storage.summary(t.id);assert.equal(summary.configured,false);assert.equal(summary.limitBytes,null);
 await db.getRepository(PlanEntity).update({key:'complete'},{trialStorageLimitBytes:0});await assert.rejects(()=>storage.reserve(t.id,'new',1));assert.equal((await storage.summary(t.id)).usedBytes,200);
 await db.getRepository(PlanEntity).update({key:'complete'},{trialStorageLimitBytes:100});
});
test('legacy gallery, family, original images and voice notes count in storage',async()=>{
 const t=await tenant();const name=randomUUID()+'.jpg';await writeFile(path.join(filesRoot,'uploads',name),Buffer.alloc(12));
 await db.query('INSERT INTO gallery_items(id,"tenantId","mediaUrl") VALUES ($1,$2,$3)',[randomUUID(),t.id,'/uploads/'+name]);assert.equal((await storage.summary(t.id)).usedBytes,12);
 assert.deepEqual([...mediaUrls({images:'/uploads/one.jpg,/uploads/two.jpg',voice_note_url:'/uploads/audio.m4a',qrUrl:'/uploads/qr.png',caption:'/uploads/not-an-attachment.jpg'})].sort(),['/uploads/audio.m4a','/uploads/one.jpg','/uploads/qr.png','/uploads/two.jpg']);
 await assert.rejects(()=>localMedia('/uploads/../.env'));await assert.rejects(()=>localMedia('/uploads/.env'));
});
test('resumable uploads are tenant-bound, enforce limits and retain data on retry',async()=>{
 const a=await tenant(),b=await tenant();const chunks=new ChunkedUploadService(storage);const init=await chunks.initialise(a.id,{fileName:'clip.mp4',fileSize:10,mimeType:'video/mp4'});
 await assert.rejects(()=>chunks.saveChunk(b.id,init.uploadId,'0',Buffer.alloc(10)));await assert.rejects(()=>chunks.complete(b.id,init.uploadId));
 await chunks.saveChunk(a.id,init.uploadId,'0',Buffer.alloc(10));const done=await chunks.complete(a.id,init.uploadId);assert.equal(done.size,10);assert.equal((await chunks.complete(a.id,init.uploadId)).url,done.url);
 assert.equal((await storage.summary(a.id)).usedBytes,10);await assert.rejects(()=>chunks.initialise(a.id,{fileName:'big.mp4',fileSize:91,mimeType:'video/mp4'}));
});
test('customer ZIP includes records and media, rejects other weddings and stays available after expiry',async()=>{
 const t=await tenant(),other=await tenant(),user=await owner(t.id);const name=randomUUID()+'.jpg';await writeFile(path.join(filesRoot,'uploads',name),Buffer.from('customer-original-media'));
 await db.query('INSERT INTO gallery_items(id,"tenantId","mediaUrl",caption,ip) VALUES ($1,$2,$3,$4,$5)',[randomUUID(),t.id,'/uploads/'+name,'My wedding','private-ip-not-for-export']);
 await assert.rejects(()=>downloads.downloadLink(user,other.id));
 const sub=await subscriptions.current(t.id);await db.getRepository(SubscriptionEntity).update(sub.id,{expiresAt:new Date(Date.now()-1000)});
 const ticket=await ticketFor(user,t.id);assert.equal((await downloads.authorizeTicket(ticket)).id,t.id);
 const response=new PassThrough();response.set=()=>response;const parts=[];response.on('data',part=>parts.push(part));const ended=new Promise(resolve=>response.on('end',resolve));await downloads.stream(ticket,response);await ended;
 const zip=Buffer.concat(parts);assert.equal(zip.readUInt32LE(0),0x04034b50);assert.ok(zip.includes(Buffer.from('wedding-data.json')));assert.ok(zip.includes(Buffer.from('customer-original-media')));assert.ok(zip.includes(Buffer.from('My wedding')));assert.ok(!zip.includes(Buffer.from('private-ip-not-for-export')));
 await db.getRepository(PlatformUserEntity).update(user.id,{tokenVersion:1});await assert.rejects(()=>downloads.authorizeTicket(ticket));
 const expired=await jwt.signAsync({typ:'wedding-export',sub:user.id,tenantId:t.id,version:1},{expiresIn:-1});await assert.rejects(()=>downloads.authorizeTicket(expired));
 const wrongPurpose=await jwt.signAsync({typ:'platform',sub:user.id,tenantId:t.id,version:1});await assert.rejects(()=>downloads.authorizeTicket(wrongPurpose));
});
test('export excludes authentication secrets and does not mistake captions for files',()=>{
 assert.deepEqual(redactData({passwordHash:'private',ip:'private',caption:'hello',nested:{token:'private',title:'safe'}}),{caption:'hello',nested:{title:'safe'}});
 assert.equal(redactData(new Date('2026-10-17T00:00:00.000Z')),'2026-10-17T00:00:00.000Z');
 assert.equal(canonicalDate('2028-02-29'),'2028-02-29');assert.throws(()=>canonicalDate('2027-02-29'));
});


test('Nest resolves shared services through actual feature modules',async()=>{
 const {Module}=require('@nestjs/common');
 const {NestFactory}=require('@nestjs/core');
 const {ConfigModule}=require('@nestjs/config');
 const {TypeOrmModule}=require('@nestjs/typeorm');
 const {PlatformModule}=require('../dist/platform/platform.module');
 const {AdminModule}=require('../dist/modules/admin/admin.module');
 const {UploadsModule}=require('../dist/modules/uploads/uploads.module');
 class TestRoot {}
 Module({imports:[ConfigModule.forRoot({isGlobal:true,ignoreEnvFile:true}),TypeOrmModule.forRoot({...db.options,synchronize:false,autoLoadEntities:true}),PlatformModule,AdminModule,UploadsModule]})(TestRoot);
 const app=await NestFactory.create(TestRoot,{logger:false,abortOnError:false});
 try {assert.ok(app.get(StorageService));assert.ok(app.get(CustomerDataService));assert.ok(app.get(WeddingDateService));}
 finally {await app.close();}
});
