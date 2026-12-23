require('reflect-metadata');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { DataSource } = require('typeorm');
const { ConfigService } = require('@nestjs/config');
const { OrganizationEntity, TenantEntity, PlatformUserEntity, TenantMemberEntity, SubscriptionEntity, PaymentEntity, PlanEntity } = require('../dist/platform/entities');
const { PartnerCreditsService, INITIAL_WEDDING_CREDITS: I } = require('../dist/platform/partners/partner-credits.service');
const { ensurePartnerSchema } = require('../dist/platform/partners/schema');
const { BillingService } = require('../dist/platform/billing/billing.service');
const { SubscriptionsService } = require('../dist/platform/billing/subscriptions.service');
const { WeddingConfigEntity, AccessCodeEntity } = require('../dist/database/entities');
const { TenantService } = require('../dist/platform/tenancy/tenant.service');
const { SiteProvisioningService } = require('../dist/platform/tenancy/site-provisioning.service');
const { OrganizationsService } = require('../dist/platform/organizations/organizations.service');
const { MembershipService } = require('../dist/platform/tenancy/membership.service');
let bootstrap, db, credits, billing, subscriptions;
const schema = 'partner_test_' + randomUUID().replaceAll('-', '');
const repo = entity => db.getRepository(entity);
async function organization() {
  return repo(OrganizationEntity).save({ name: 'Test Partner', slug: randomUUID(), ownerUserId: randomUUID(), status: 'active' });
}
async function wedding(org) {
  return repo(TenantEntity).save({ name: 'Test Wedding', slug: randomUUID(), organizationId: org.id });
}
async function client(tenant, role = 'client_owner') {
  const user = await repo(PlatformUserEntity).save({ email: randomUUID() + '@example.invalid', fullName: 'Couple', passwordHash: 'unused', role: 'client' });
  await repo(TenantMemberEntity).save({ tenantId: tenant.id, userId: user.id, role });
  return user;
}
async function payment(org, tenant, payer, status = 'paid') {
  return repo(PaymentEntity).save({ tenantId: tenant.id, organizationId: org.id, provider: 'stripe', providerRef: randomUUID(), status, planKey: 'complete', billingCycle: 'monthly', amount: 1000, currency: 'EUR', payerEmail: payer.email });
}
async function consume(org, fail = false) {
  return credits.createWedding(org.id, async manager => {
    const tenant = await manager.save(TenantEntity, { name: 'Credit Wedding', slug: randomUUID(), organizationId: org.id });
    if (fail) throw Error('provisioning failed');
    return { tenantId: tenant.id, result: tenant };
  });
}
before(async () => {
  const url = process.env.TEST_DATABASE_URL;
  assert.ok(url, 'Set TEST_DATABASE_URL to an isolated local PostgreSQL database');
  assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname));
  bootstrap = await new DataSource({ type: 'postgres', url }).initialize();
  await bootstrap.query(`CREATE SCHEMA "${schema}"`);
  await bootstrap.query(`CREATE FUNCTION "${schema}".uuid_generate_v4() RETURNS uuid LANGUAGE SQL AS 'SELECT gen_random_uuid()'`);
  db = await new DataSource({ type: 'postgres', url, schema, installExtensions: false, extra: { options: `-c search_path=${schema},public` }, entities: [OrganizationEntity,TenantEntity,PlatformUserEntity,TenantMemberEntity,SubscriptionEntity,PaymentEntity,PlanEntity,WeddingConfigEntity,AccessCodeEntity], synchronize: true }).initialize();
  await ensurePartnerSchema(db);
  credits = new PartnerCreditsService(db);
  subscriptions = new SubscriptionsService(repo(PlanEntity), repo(SubscriptionEntity));
  billing = new BillingService(repo(PaymentEntity),repo(SubscriptionEntity),repo(TenantEntity),repo(OrganizationEntity),subscriptions,{}, {}, {}, new ConfigService(),credits);
});
after(async () => {
  if (db?.isInitialized) await db.destroy();
  if (bootstrap?.isInitialized) { await bootstrap.query(`DROP SCHEMA "${schema}" CASCADE`); await bootstrap.destroy(); }
});
test('initial free credits are granted once, including concurrent requests', async () => {
  const org = await organization();
  const summaries = await Promise.all(Array.from({length:8},()=>credits.summary(org.id)));
  assert.ok(summaries.every(s=>s.balance === I));
  assert.equal(summaries[0].history.length,1);
});
test('concurrent wedding creation cannot spend the last credit twice', async () => {
  const org=await organization();
  const results=await Promise.allSettled(Array.from({length:8},()=>consume(org)));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,I);
  assert.equal(await repo(TenantEntity).countBy({organizationId:org.id}),I);
  const s=await credits.summary(org.id);
  assert.equal(s.balance,0); assert.equal(s.canCreateWedding,false); assert.equal(s.creditsUsed,I);
  // No access/status change to existing weddings at zero balance.
  assert.ok((await repo(TenantEntity).findBy({organizationId:org.id})).every(t=>t.status==='active'));
});
test('failed provisioning rolls back both the wedding and its credit',async()=>{
  const org=await organization(); await credits.summary(org.id);
  await assert.rejects(consume(org,true),/provisioning failed/);
  assert.equal((await credits.summary(org.id)).balance,I);
  assert.equal(await repo(TenantEntity).countBy({organizationId:org.id}),0);
});
test('confirmed couple payment earns exactly one referral credit under retries',async()=>{
  const org=await organization(), tenant=await wedding(org), user=await client(tenant);
  const p=await payment(org,tenant,user);
  await Promise.all(Array.from({length:8},()=>credits.rewardPayment(p)));
  const s=await credits.summary(org.id);
  assert.equal(s.balance,I+1); assert.equal(s.referrals,1);
  const renewal=await payment(org,tenant,user); await credits.rewardPayment(renewal);
  assert.equal((await credits.summary(org.id)).balance,I+1);
});
test('same couple cannot earn rewards through multiple weddings or partners',async()=>{
  const a=await organization(),b=await organization(),ta=await wedding(a),tb=await wedding(b),u=await client(ta);
  await repo(TenantMemberEntity).save({tenantId:tb.id,userId:u.id,role:'client_owner'});
  const pa=await payment(a,ta,u),pb=await payment(b,tb,u);
  await Promise.all([credits.rewardPayment(pa),credits.rewardPayment(pb)]);
  assert.equal((await credits.summary(a.id)).balance+(await credits.summary(b.id)).balance,2*I+1);
});
test('pending, zero-value and organiser-paid purchases do not earn rewards',async()=>{
  const org=await organization(),tenant=await wedding(org),user=await client(tenant);
  await credits.rewardPayment(await payment(org,tenant,user,'pending'));
  const free=await payment(org,tenant,user); free.amount=0; await repo(PaymentEntity).save(free); await credits.rewardPayment(free);
  const organizer=await repo(PlatformUserEntity).save({email:randomUUID()+'@example.invalid',fullName:'Planner',passwordHash:'unused',role:'organizer_owner',organizationId:org.id});
  await credits.rewardPayment(await payment(org,tenant,organizer));
  assert.equal((await credits.summary(org.id)).balance,I);
});
test('refund reversal is idempotent and cannot resurrect on a late payment event',async()=>{
  const org=await organization(),tenant=await wedding(org),user=await client(tenant),p=await payment(org,tenant,user,'pending');
  await billing.confirm(p.providerRef);
  assert.equal((await credits.summary(org.id)).balance,I+1);
  await Promise.all([billing.recordRefund(p.id),billing.recordRefund(p.id)]);
  assert.equal((await credits.summary(org.id)).balance,I);
  await billing.confirm(p.providerRef); await credits.rewardPayment({...p,status:'paid'});
  assert.equal((await credits.summary(org.id)).balance,I);
  assert.equal((await repo(PaymentEntity).findOneByOrFail({id:p.id})).status,'refunded');
});
test('refund of an already spent reward can leave debt, without deleting weddings',async()=>{
  const org=await organization(),tenant=await wedding(org),user=await client(tenant),p=await payment(org,tenant,user);
  await credits.rewardPayment(p);
  for(let i=0;i<I+1;i++)await consume(org);
  await billing.recordRefund(p.id);
  assert.equal((await credits.summary(org.id)).balance,-1);
  await assert.rejects(consume(org));
  assert.equal(await repo(TenantEntity).countBy({organizationId:org.id}),I+2);
});
test('couple handover starts one fresh two-day trial, with no card or payment',async()=>{
  const org=await organization(),tenant=await wedding(org);
  const old=await subscriptions.startTrial(tenant.id); old.expiresAt=new Date(Date.now()-86400000); await repo(SubscriptionEntity).save(old);
  await credits.startCoupleTrial(tenant.id);
  const trial=await subscriptions.effective(tenant.id);
  assert.ok(trial.isTrial); assert.ok(trial.expiresAt.getTime()>Date.now()+47*3600000);
  await credits.startCoupleTrial(tenant.id);
  assert.equal(await repo(SubscriptionEntity).countBy({tenantId:tenant.id}),2);
  assert.equal(await repo(PaymentEntity).countBy({tenantId:tenant.id}),0);
});
test('handover cannot overwrite a paid package',async()=>{
  const org=await organization(),tenant=await wedding(org);
  const paid=await subscriptions.grant(tenant.id,'website','yearly');
  await credits.startCoupleTrial(tenant.id);
  assert.equal((await subscriptions.effective(tenant.id)).id,paid.id);
  assert.equal(await repo(SubscriptionEntity).countBy({tenantId:tenant.id}),1);
});
test('couple owners can purchase while team-management permissions stay restricted',async()=>{
  const org=await organization(),tenant=await wedding(org),user=await client(tenant);
  const membership=new MembershipService(repo(TenantMemberEntity),repo(TenantEntity),repo(OrganizationEntity));
  const principal={...user,tenantId:null};
  assert.equal((await membership.requirePurchaseAccess(principal,tenant.id)).tenant.id,tenant.id);
  await assert.rejects(membership.requireBillingAccess(principal,tenant.id));
  const member=await client(tenant,'client_member'); await assert.rejects(membership.requirePurchaseAccess(member,tenant.id));
  const other=await wedding(await organization()); await assert.rejects(membership.requirePurchaseAccess(principal,other.id));
});

test('real wedding provisioning commits config, trial, logins, and credit together',async()=>{
  const org=await organization();
  const owner=await repo(PlatformUserEntity).save({id:org.ownerUserId,email:randomUUID()+'@example.invalid',fullName:'Planner',passwordHash:'unchanged-hash',role:'organizer_owner',organizationId:org.id});
  const tenants=new TenantService({},repo(TenantEntity),repo(OrganizationEntity));
  const service=new OrganizationsService(repo(OrganizationEntity),repo(TenantEntity),repo(PlatformUserEntity),repo(TenantMemberEntity),null,repo(SubscriptionEntity),repo(AccessCodeEntity),repo(WeddingConfigEntity),null,null,null,null,tenants,new SiteProvisioningService(repo(AccessCodeEntity)),null,subscriptions,null,null,new ConfigService(),credits);
  const created=await service.createWedding(owner,{brideName:'Test Bride',groomName:'Test Groom',weddingDate:'2027-05-01'});
  assert.equal((await credits.summary(org.id)).balance,I-1);
  assert.equal(created.plan.isTrial,true);
  assert.equal((await repo(WeddingConfigEntity).findOneByOrFail({tenantId:created.id})).brideName,'Test Bride');
  const logins=await repo(AccessCodeEntity).findBy({tenantId:created.id});
  assert.equal(logins.length,2);assert.notEqual(logins[0].code,logins[1].code);
  assert.equal(logins.find(l=>l.platformUserId===owner.id).passwordHash,'unchanged-hash');
  await assert.rejects(service.createWedding({...owner,id:randomUUID()},{brideName:'Failed',groomName:'Wedding'}));
  assert.equal((await credits.summary(org.id)).balance,I-1);
  assert.equal(await repo(TenantEntity).countBy({organizationId:org.id}),1);
  assert.equal(await repo(SubscriptionEntity).countBy({tenantId:created.id}),1);
});
test('schema setup is repeatable with live credit history',async()=>{
  const org=await organization();await consume(org);
  await ensurePartnerSchema(db);await ensurePartnerSchema(db);
  assert.equal((await credits.summary(org.id)).balance,I-1);
});
test('billing email can differ from the authenticated couple without losing their reward or receipt',async()=>{
  const org=await organization(),tenant=await wedding(org),user=await client(tenant);
  const p=await payment(org,tenant,{email:'billing@example.invalid'});
  p.checkoutEmail=user.email;await repo(PaymentEntity).save(p);
  await credits.rewardPayment(p);
  assert.equal((await credits.summary(org.id)).balance,I+1);
  const receipts=await billing.listForPayer(tenant.id,user.email);
  assert.equal(receipts.length,1);assert.equal(receipts[0].commissionRate,undefined);
  assert.equal((await billing.listForPayer(tenant.id,'unrelated@example.invalid')).length,0);
});
test('signed full-refund events expire their package and reverse rewards; partial refunds do not',async()=>{
  const { StripeProvider } = require('../dist/platform/billing/stripe.provider');
  const { createHmac } = require('node:crypto');
  const secret='isolated-stripe-webhook-test-secret';
  const stripe=new StripeProvider(new ConfigService({STRIPE_WEBHOOK_SECRET:secret}));
  const service=new BillingService(repo(PaymentEntity),repo(SubscriptionEntity),repo(TenantEntity),repo(OrganizationEntity),subscriptions,{},stripe,{},new ConfigService(),credits);
  const org=await organization(),tenant=await wedding(org),user=await client(tenant),p=await payment(org,tenant,user,'pending');
  const sub=await subscriptions.startTrial(tenant.id);sub.isTrial=false;sub.status='pending';await repo(SubscriptionEntity).save(sub);
  p.subscriptionId=sub.id;await repo(PaymentEntity).save(p);
  const send=async object=>{
    const body=JSON.stringify(object),timestamp=Math.floor(Date.now()/1000);
    const sig=createHmac('sha256',secret).update(`${timestamp}.${body}`).digest('hex');
    return service.handleStripeWebhook(body,`t=${timestamp},v1=${sig}`);
  };
  await assert.rejects(service.handleStripeWebhook('{}','invalid'));
  await send({type:'checkout.session.completed',data:{object:{id:p.providerRef,payment_status:'paid',payment_intent:'pi_'+p.id,customer_details:{email:user.email}}}});
  assert.equal((await credits.summary(org.id)).balance,I+1);
  await send({type:'charge.refunded',data:{object:{id:'ch_'+p.id,payment_intent:'pi_'+p.id,refunded:false}}});
  assert.equal((await credits.summary(org.id)).balance,I+1);
  const full={type:'charge.refunded',data:{object:{id:'ch_'+p.id,payment_intent:'pi_'+p.id,refunded:true}}};
  await send(full);await send(full);
  assert.equal((await credits.summary(org.id)).balance,I);
  assert.equal((await repo(SubscriptionEntity).findOneByOrFail({id:sub.id})).status,'expired');
  await send({type:'checkout.session.completed',data:{object:{id:p.providerRef,payment_status:'paid',payment_intent:'pi_'+p.id}}});
  assert.equal((await repo(SubscriptionEntity).findOneByOrFail({id:sub.id})).status,'expired');
});


test('free weddings exhaust credits, then a qualifying couple purchase unlocks one more wedding',async()=>{
  const org=await organization(); const weddings=[];
  for(let i=0;i<I;i++)weddings.push(await consume(org));
  assert.equal((await credits.summary(org.id)).balance,0);
  await assert.rejects(consume(org),/no wedding credits/);
  const payer=await client(weddings[0]); const p=await payment(org,weddings[0],payer);
  await credits.rewardPayment(p); await credits.rewardPayment(p);
  assert.equal((await credits.summary(org.id)).balance,1);
  await consume(org); assert.equal((await credits.summary(org.id)).balance,0);
});

test('admin adds and removes credits with immutable reason and actor audit',async()=>{
  const org=await organization(),actor=randomUUID();
  let result=await credits.adjustByAdmin(org.id,actor,{amount:3,expectedBalance:I,requestId:randomUUID(),note:'  Support grant  '});
  assert.equal(result.balance,I+3);
  const entry=result.history.find(e=>e.reason==='admin_adjustment');
  assert.equal(entry.note,'Support grant');assert.equal(entry.actorUserId,actor);assert.equal(entry.amount,3);
  result=await credits.adjustByAdmin(org.id,actor,{amount:-(I+3),expectedBalance:I+3,requestId:randomUUID(),note:'Remove unused allocation'});
  assert.equal(result.balance,0);assert.equal(result.canCreateWedding,false);
  await assert.rejects(consume(org),/no wedding credits/);
  assert.equal((await credits.summary(org.id)).history.find(e=>e.amount===3).actorUserId,undefined);
});

test('repeated admin save with the same reference applies once, including concurrent retries',async()=>{
  const org=await organization(),actor=randomUUID();
  const input={amount:2,expectedBalance:I,requestId:randomUUID(),note:'Retry-safe adjustment'};
  await Promise.all(Array.from({length:6},()=>credits.adjustByAdmin(org.id,actor,input)));
  assert.equal((await credits.summary(org.id)).balance,I+2);
  assert.equal((await credits.summary(org.id)).history.filter(e=>e.reason==='admin_adjustment').length,1);
  await assert.rejects(credits.adjustByAdmin(org.id,actor,{...input,amount:4}),/already been used/);
});

test('stale admin adjustments and excessive removals fail without changing balance',async()=>{
  const org=await organization(),actor=randomUUID();await credits.summary(org.id);
  await assert.rejects(credits.adjustByAdmin(org.id,actor,{amount:1,expectedBalance:I-1,requestId:randomUUID(),note:'Stale request'}),/changed while/);
  await assert.rejects(credits.adjustByAdmin(org.id,actor,{amount:-(I+1),expectedBalance:I,requestId:randomUUID(),note:'Too many credits'}),/more credits/);
  for(const amount of [0,1.5,1000001])await assert.rejects(credits.adjustByAdmin(org.id,actor,{amount,expectedBalance:I,requestId:randomUUID(),note:'Invalid amount'}));
  await assert.rejects(credits.adjustByAdmin(org.id,actor,{amount:1,expectedBalance:I,requestId:randomUUID(),note:' '}));
  assert.equal((await credits.summary(org.id)).balance,I);
});

test('concurrent admin changes cannot use a stale balance and wedding creation cannot overspend',async()=>{
  const org=await organization(),actor=randomUUID();await credits.summary(org.id);
  const results=await Promise.allSettled([credits.adjustByAdmin(org.id,actor,{amount:-I,expectedBalance:I,requestId:randomUUID(),note:'Remove allocation'}),consume(org)]);
  const balance=(await credits.summary(org.id)).balance;
  assert.ok(balance===0||balance===I-1);assert.ok(results.some(r=>r.status==='rejected'));
  assert.ok(balance>=0);
});

test('admin can adjust suspended organisers without enabling wedding creation',async()=>{
  const org=await organization(),actor=randomUUID();await credits.summary(org.id);
  await repo(OrganizationEntity).update(org.id,{status:'suspended'});
  const result=await credits.adjustByAdmin(org.id,actor,{amount:2,expectedBalance:I,requestId:randomUUID(),note:'Account correction'});
  assert.equal(result.balance,I+2);assert.equal(result.canCreateWedding,false);
  await assert.rejects(consume(org),/suspended/);
});

test('credit administration controller retains current-user Super Admin protection',async()=>{
  const { GUARDS_METADATA }=require('@nestjs/common/constants');
  const { PlatformAdminController }=require('../dist/platform/admin/platform-admin.controller');
  const { PlatformSuperAdminGuard }=require('../dist/platform/auth/platform-super-admin.guard');
  const { PlatformAccountsGuard }=require('../dist/platform/auth/platform-business.guard');
  // The admin controller is default-deny: only Super Admin, plus Accounts on endpoints marked for it.
  assert.ok(Reflect.getMetadata(GUARDS_METADATA,PlatformAdminController).includes(PlatformAccountsGuard));
  for(const handler of ['organizationCredits','adjustOrganizationCredits']){
    assert.equal(typeof PlatformAdminController.prototype[handler],'function');
    assert.notEqual(Reflect.getMetadata('platform:accounts-access',PlatformAdminController.prototype[handler]),true);
  }
  for(const role of ['organizer_owner','organizer_staff','client','owner','platform_support']){
    const user={id:randomUUID(),email:'test@example.invalid',role,active:true,tokenVersion:1};
    const request={headers:{authorization:'Bearer test'}};
    const guard=new PlatformSuperAdminGuard({verifyAsync:async()=>({typ:'platform',sub:user.id,tokenVersion:1})},{findOne:async()=>user});
    await assert.rejects(guard.canActivate({switchToHttp:()=>({getRequest:()=>request})}),/administrators only/);
  }
});
