require('reflect-metadata');
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID,createHash}=require('node:crypto');
const {mkdtemp,rm,readdir}=require('node:fs/promises');
const {tmpdir}=require('node:os');const path=require('node:path');
const {DataSource}=require('typeorm');
const {OrganizationEntity,PlatformUserEntity,TenantEntity,TenantMemberEntity}=require('../dist/platform/entities');
const {MembershipService}=require('../dist/platform/tenancy/membership.service');
const {PlanningService}=require('../dist/platform/planning/planning.service');
const {PlanningRemindersService}=require('../dist/platform/planning/planning-reminders.service');
const {NotificationsService}=require('../dist/platform/notifications/notifications.service');
const {ensurePlanningSchema}=require('../dist/platform/planning/planning.schema');
const {ensureTeamChatSchema}=require('../dist/platform/team-chat/team-chat.schema');
const {validatePlanningData}=require('../dist/platform/planning/planning.fields');
const schema='planning_test_'+randomUUID().replaceAll('-','');
let bootstrap,db,service,membership,notifications,filesRoot;const originalCwd=process.cwd();
const repo=entity=>db.getRepository(entity);
const principal=u=>({...u,tenantId:u.tenantId??null,organizationId:u.organizationId??null,tokenVersion:0});
async function setup(){
 const owner=await repo(PlatformUserEntity).save({email:randomUUID()+'@example.invalid',fullName:'Planner',passwordHash:'unused',role:'organizer_owner'});
 const org=await repo(OrganizationEntity).save({name:'Agency',slug:randomUUID(),ownerUserId:owner.id});owner.organizationId=org.id;await repo(PlatformUserEntity).save(owner);
 const wedding=await repo(TenantEntity).save({name:'Test Couple',slug:randomUUID(),organizationId:org.id,weddingDate:'2027-06-20'});
 const client=await repo(PlatformUserEntity).save({email:randomUUID()+'@example.invalid',fullName:'Couple',passwordHash:'unused',role:'client'});
 await repo(TenantMemberEntity).save({tenantId:wedding.id,userId:client.id,role:'client_owner'});
 return {owner:principal(owner),client:principal(client),org,wedding};
}
async function item(f,kind,data,shared=false){return service.save(f.owner,{kind,data,tenantId:kind==='lead'?undefined:f.wedding.id,shared});}
before(async()=>{
 const url=process.env.TEST_DATABASE_URL;assert.ok(url&&['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname),'Use a local test database');
 bootstrap=await new DataSource({type:'postgres',url}).initialize();await bootstrap.query(`CREATE SCHEMA "${schema}"`);
  await bootstrap.query(`CREATE FUNCTION "${schema}".uuid_generate_v4() RETURNS uuid LANGUAGE SQL AS 'SELECT gen_random_uuid()'`);
 db=await new DataSource({type:'postgres',url,schema,installExtensions:false,extra:{options:`-c search_path=${schema},public`},entities:[OrganizationEntity,PlatformUserEntity,TenantEntity,TenantMemberEntity],synchronize:true}).initialize();
 await ensurePlanningSchema(db);await ensureTeamChatSchema(db);
 notifications=new NotificationsService(db,{});await notifications.onModuleInit();
 membership=new MembershipService(repo(TenantMemberEntity),repo(TenantEntity),repo(OrganizationEntity));service=new PlanningService(db,membership,notifications);
 filesRoot=await mkdtemp(path.join(tmpdir(),'wedding-planning-files-'));process.chdir(filesRoot);
});
after(async()=>{
 process.chdir(originalCwd);if(db?.isInitialized)await db.destroy();
 if(bootstrap?.isInitialized){await bootstrap.query(`DROP SCHEMA "${schema}" CASCADE`);await bootstrap.destroy();}
 if(filesRoot){assert.ok(filesRoot.startsWith(path.join(tmpdir(),'wedding-planning-files-')));await rm(filesRoot,{recursive:true,force:true});}
});
test('staff can access only assigned weddings and restricted members remain read-only',async()=>{
 const f=await setup();const staff=principal(await repo(PlatformUserEntity).save({email:randomUUID()+'@example.invalid',fullName:'Staff',passwordHash:'unused',role:'organizer_staff',organizationId:f.org.id}));
 await assert.rejects(membership.requireAccess(staff,f.wedding.id));
 const grant=await repo(TenantMemberEntity).save({tenantId:f.wedding.id,userId:staff.id,role:'organizer_staff',permissions:[]});
 assert.equal((await membership.requireAccess(staff,f.wedding.id)).permissions.length,0);
 await assert.rejects(service.save(staff,{kind:'task',tenantId:f.wedding.id,data:{title:'Forbidden'}}));
 grant.permissions=null;await repo(TenantMemberEntity).save(grant);
 const created=await service.save(staff,{kind:'task',tenantId:f.wedding.id,data:{title:'Assigned wedding work'}});assert.equal(created.tenantId,f.wedding.id);
 await assert.rejects(service.save(staff,{kind:'document',tenantId:f.wedding.id,data:{title:'Contract',documentType:'contract',content:'terms'}}));
 await assert.rejects(service.save(staff,{kind:'lead',data:{title:'Enquiry'}}));
});
test('staff membership in another organisation cannot leak through the global list',async()=>{
 const a=await setup(),b=await setup();
 const staff=principal(await repo(PlatformUserEntity).save({email:randomUUID()+'@example.invalid',fullName:'Staff',passwordHash:'unused',role:'organizer_staff',organizationId:a.org.id}));
 await repo(TenantMemberEntity).save({tenantId:b.wedding.id,userId:staff.id,role:'organizer_staff'});
 await item(b,'task',{title:'Other agency private task'});
 const list=await service.list(staff);assert.equal(list.records.length,0);assert.equal(list.weddings.length,0);
});
test('couples see shared work only and cannot create, edit or delete organiser data',async()=>{
 const f=await setup(),privateItem=await item(f,'task',{title:'Internal task'}),shared=await item(f,'task',{title:'Couple task',assigneeId:f.client.id},true);
 const list=await service.list(f.client,f.wedding.id);assert.equal(list.canEdit,false);assert.deepEqual(list.records.map(r=>r.id),[shared.id]);
 await assert.rejects(service.get(f.client,privateItem.id));
 await assert.rejects(service.save(f.client,{kind:'task',tenantId:f.wedding.id,data:{title:'No'}}));
 await assert.rejects(service.remove(f.client,shared.id,shared.version));
 await service.respond(f.client,shared.id,{action:'complete',version:shared.version});
 assert.equal((await service.get(f.owner,shared.id)).data.status,'done');
 await assert.rejects(service.respond(f.client,shared.id,{action:'complete',version:shared.version}));
});
test('all mutations enforce tenant and organisation isolation',async()=>{
 const a=await setup(),b=await setup(),row=await item(a,'task',{title:'Private work'});
 await assert.rejects(service.get(b.owner,row.id));await assert.rejects(service.list(b.owner,a.wedding.id));
 await assert.rejects(service.save(b.owner,{kind:'task',tenantId:a.wedding.id,data:{title:'Intrusion'},version:1},row.id));
 await assert.rejects(service.remove(b.owner,row.id,1));
 assert.equal((await service.get(a.owner,row.id)).data.title,'Private work');
});
test('concurrent edits reject stale versions without losing data',async()=>{
 const f=await setup(),row=await item(f,'task',{title:'Original'});
 const edit=title=>service.save(f.owner,{kind:'task',tenantId:f.wedding.id,data:{title},version:row.version},row.id);
 const result=await Promise.allSettled([edit('First'),edit('Second')]);assert.equal(result.filter(r=>r.status==='fulfilled').length,1);assert.equal((await service.get(f.owner,row.id)).version,2);
 await assert.rejects(service.remove(f.owner,row.id,1));
});
test('budget and vendor workflows retain amounts as integers and validate wedding references',async()=>{
 const f=await setup(),other=await setup(),v=await item(f,'vendor',{title:'Photographer',category:'Photo',status:'booked',quoteAmount:150000,depositPaid:50000,balanceDue:100000,currency:'EUR'});
 const cost=await item(f,'budget',{title:'Photography',vendorId:v.id,estimate:160000,actual:150000,paid:50000,currency:'EUR'});
 assert.equal(cost.data.actual-cost.data.paid,100000);
 await assert.rejects(item(other,'budget',{title:'Wrong vendor',vendorId:v.id,actual:1}));
 await assert.rejects(service.remove(f.owner,v.id,v.version));
 for(const value of [-1,1.5,Infinity,Number.MAX_SAFE_INTEGER])assert.throws(()=>validatePlanningData('budget',{title:'Bad',actual:value}));
 assert.throws(()=>validatePlanningData('vendor',{title:'Bad',email:'not an email'}));
});
test('guest RSVPs, dietary needs, households and seating survive editing',async()=>{
 const f=await setup(),g=await item(f,'guest',{title:'Guest A',household:'Family A',rsvp:'pending',plusOne:'Guest B',meal:'Vegetarian',dietary:'Nut allergy',tableName:'Table 3'});
 const updated=await service.save(f.owner,{kind:'guest',tenantId:f.wedding.id,data:{...g.data,rsvp:'attending'},version:g.version},g.id);
 assert.equal(updated.data.rsvp,'attending');assert.equal(updated.data.tableName,'Table 3');assert.equal(updated.data.dietary,'Nut allergy');
 assert.throws(()=>validatePlanningData('guest',{title:'Invalid',rsvp:'maybe'}));
});
test('wedding-day timelines and appointments validate times and assignments',async()=>{
 const f=await setup();const timeline=await item(f,'timeline',{title:'Ceremony',startAt:'2027-06-20T12:00:00Z',endAt:'2027-06-20T13:00:00Z',assigneeId:f.client.id,location:'Garden'});
 assert.equal(timeline.data.startAt,'2027-06-20T12:00:00.000Z');
 await item(f,'appointment',{title:'Venue visit',startAt:'2027-03-20T12:00:00+02:00'});
 await assert.rejects(item(f,'task',{title:'Invalid person',assigneeId:randomUUID()}));
 assert.throws(()=>validatePlanningData('timeline',{title:'Backwards',startAt:'2027-06-20T14:00:00Z',endAt:'2027-06-20T13:00:00Z'}));
 assert.throws(()=>validatePlanningData('appointment',{title:'No timezone',startAt:'2027-06-20T13:00'}));
});
test('checklist templates are dated relative to wedding day and idempotent under retries',async()=>{
 const f=await setup();await Promise.all([service.seedChecklist(f.owner,f.wedding.id),service.seedChecklist(f.owner,f.wedding.id)]);
 const list=await service.list(f.owner,f.wedding.id),tasks=list.records.filter(r=>r.kind==='task');assert.equal(tasks.length,12);
 const timeline=tasks.find(r=>r.data.templateKey==='run-sheet');assert.equal(timeline.data.dueAt,'2027-06-13T09:00:00.000Z');
 await repo(TenantEntity).update(f.wedding.id,{weddingDate:null});await assert.rejects(service.seedChecklist(f.owner,f.wedding.id));
});
test('enquiries progress through business stages and stay private from couples',async()=>{
 const f=await setup(),lead=await item(f,'lead',{title:'New enquiry',email:'couple@example.invalid',stage:'new',nextFollowUpAt:'2027-01-01T10:00:00Z'});
 assert.equal(lead.tenantId,null);
 const updated=await service.save(f.owner,{kind:'lead',data:{...lead.data,stage:'booked'},version:lead.version},lead.id);assert.equal(updated.data.stage,'booked');
 await assert.rejects(service.get(f.client,lead.id));
 const other=await setup();await assert.rejects(service.get(other.owner,lead.id));
});
test('contract acceptance records the exact version, account, name, timestamp and content snapshot',async()=>{
 const f=await setup(),doc=await item(f,'document',{title:'Planning agreement',documentType:'contract',content:'Plan the wedding for EUR 1000.',status:'sent',amount:100000,currency:'EUR'},true);
 await service.respond(f.client,doc.id,{action:'accept',version:doc.version,name:'Test Couple'});
 const [response]=await db.query('SELECT * FROM wedding_planning_responses WHERE "recordId"=$1',[doc.id]);assert.equal(response.userId,f.client.id);assert.equal(response.name,'Test Couple');assert.ok(response.createdAt);assert.equal(response.contentHash,createHash('sha256').update(JSON.stringify(doc.data)).digest('hex'));
 const changed=await service.save(f.owner,{kind:'document',tenantId:f.wedding.id,data:{...doc.data,content:'Revised scope',status:'sent'},shared:true,version:doc.version},doc.id);
 assert.equal(changed.version,2);assert.equal((await service.list(f.client,f.wedding.id)).responses.length,0);
 await assert.rejects(service.respond(f.client,doc.id,{action:'accept',version:1,name:'Old version'}));
 const history=await db.query('SELECT snapshot FROM wedding_planning_activity WHERE "recordId"=$1 ORDER BY "createdAt"',[doc.id]);assert.ok(history.some(h=>h.snapshot.content==='Plan the wedding for EUR 1000.'));
});
test('couple decisions can be approved or rejected once and cannot be forged by organisers',async()=>{
 const f=await setup(),decision=await item(f,'decision',{title:'Approve the menu',status:'pending',assigneeId:f.client.id},true);
 await assert.rejects(service.respond(f.owner,decision.id,{action:'approve',version:1}));
 await service.respond(f.client,decision.id,{action:'reject',version:1,comment:'Please add a vegan option'});
 assert.equal((await service.get(f.owner,decision.id)).data.status,'rejected');
});
test('planning fee invoices require real payment recording details and cannot be accepted as contracts',async()=>{
 const f=await setup(),invoice=await item(f,'document',{title:'Planning fee',documentType:'invoice',content:'Wedding planning services',amount:100000,currency:'EUR',status:'sent'},true);
 await assert.rejects(service.respond(f.client,invoice.id,{action:'accept',version:1,name:'No'}));
 await assert.rejects(service.save(f.owner,{kind:'document',tenantId:f.wedding.id,data:{...invoice.data,status:'paid'},version:1},invoice.id));
 const paid=await service.save(f.owner,{kind:'document',tenantId:f.wedding.id,data:{...invoice.data,status:'paid',paidAt:'2027-01-01T10:00:00Z',paymentMethod:'Bank transfer',paymentReference:'TEST-REF'},version:1},invoice.id);
 assert.equal(paid.data.status,'paid');
});
test('private documents are inaccessible to staff and other couples',async()=>{
 const f=await setup(),doc=await item(f,'document',{title:'Internal proposal',documentType:'proposal',content:'Private margin',status:'draft'});
 const staff=principal(await repo(PlatformUserEntity).save({email:randomUUID()+'@example.invalid',fullName:'Staff',passwordHash:'unused',role:'organizer_staff',organizationId:f.org.id}));await repo(TenantMemberEntity).save({tenantId:f.wedding.id,userId:staff.id,role:'organizer_staff'});
 assert.equal((await service.list(staff,f.wedding.id)).records.length,0);await assert.rejects(service.get(staff,doc.id));await assert.rejects(service.get(f.client,doc.id));
});
test('private file uploads/downloads enforce access and never expose storage keys',async()=>{
 const f=await setup(),file={buffer:Buffer.from('%PDF-1.7\nprivate test file'),originalname:'contract.pdf',mimetype:'application/pdf'};
 const row=await service.upload(f.owner,{tenantId:f.wedding.id,title:'Private contract'},file);assert.equal(row.data.storageKey,undefined);
 assert.equal((await service.download(f.owner,row.id)).buffer.toString(),file.buffer.toString());await assert.rejects(service.download(f.client,row.id));
 const shared=await service.upload(f.owner,{tenantId:f.wedding.id,title:'Shared document',shared:'true'},file);assert.ok((await service.download(f.client,shared.id)).buffer.length);
 const other=await setup();await assert.rejects(service.download(other.owner,shared.id));
 await assert.rejects(service.upload(f.owner,{tenantId:f.wedding.id,title:'Script'},{buffer:Buffer.from('<script>alert(1)</script>'),originalname:'bad.pdf'}));
 assert.equal((await readdir(path.join(filesRoot,'private','planning'))).length,2);
 await service.remove(f.owner,row.id,row.version);await assert.rejects(service.download(f.owner,row.id));
});
test('reminders deduplicate across sweeps and shared assignments notify the couple',async()=>{
 const f=await setup(),row=await item(f,'task',{title:'Overdue couple task',assigneeId:f.client.id,dueAt:new Date(Date.now()-3600000).toISOString()},true);
 const before=await db.query('SELECT * FROM platform_notifications WHERE "userId"=$1',[f.client.id]);assert.ok(before.some(n=>n.title==='Planning update'));
 const reminders=new PlanningRemindersService(db,notifications);await reminders.sweep();
 const [first]=await db.query('SELECT count(*)::int AS n FROM platform_notifications WHERE "dedupeKey"=$1',[`planning:${row.id}:1:overdue`]);assert.equal(first.n,2);
 await reminders.sweep();const [second]=await db.query('SELECT count(*)::int AS n FROM platform_notifications WHERE "dedupeKey"=$1',[`planning:${row.id}:1:overdue`]);assert.equal(second.n,2);
});
test('existing team-chat tasks appear alongside planning tasks in their wedding scope',async()=>{
 const f=await setup();await db.query(`INSERT INTO team_tasks (id,"organizationId","organizerId","assigneeId","clientTaskId","tenantId",title) VALUES ($1,$2,$3,$4,$5,$6,'Existing team task')`,[randomUUID(),f.org.id,f.owner.id,f.owner.id,randomUUID(),f.wedding.id]);
 const list=await service.list(f.owner,f.wedding.id);assert.equal(list.legacyTasks.length,1);assert.equal(list.legacyTasks[0].title,'Existing team task');
 const other=await setup();assert.equal((await service.list(other.owner)).legacyTasks.length,0);
});
test('schema setup is repeatable and unsupported fields are rejected',async()=>{
 await ensurePlanningSchema(db);await ensurePlanningSchema(db);assert.throws(()=>validatePlanningData('task',{title:'Task',storageKey:'escape'}));assert.throws(()=>validatePlanningData('task',{title:'   '}));
});
test('guest CSV import handles quoted fields and rolls back invalid batches',async()=>{
 const f=await setup();const result=await service.importGuests(f.owner,f.wedding.id,'title,email,rsvp,notes\r\n"Guest, One",one@example.invalid,attending,"Line 1\nLine 2"\r\nGuest Two,two@example.invalid,pending,"He said ""hello"""');
 assert.equal(result.created,2);const list=await service.list(f.owner,f.wedding.id);assert.ok(list.records.some(r=>r.data.title==='Guest, One'&&r.data.notes==='Line 1\nLine 2'));
 await assert.rejects(service.importGuests(f.owner,f.wedding.id,'title,email\nGood,good@example.invalid\nBad,invalid-email'));
 assert.equal((await service.list(f.owner,f.wedding.id)).records.filter(r=>r.kind==='guest').length,2);
 await assert.rejects(service.importGuests(f.client,f.wedding.id,'title\nClient-created'));
});
