require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { PlatformAuthService } = require('../dist/platform/auth/platform-auth.service');
const { PlatformBusinessGuard, PlatformAccountsGuard } = require('../dist/platform/auth/platform-business.guard');
const { PlatformAdminController } = require('../dist/platform/admin/platform-admin.controller');
const { ConfigService } = require('@nestjs/config');
const roles = ['owner','client','organizer_owner','organizer_staff','platform_super_admin','platform_support','platform_developer','platform_sales','platform_marketing','platform_finance','platform_accounts'];
const staff = roles.filter(r => r.startsWith('platform_'));
const passwordHash = bcrypt.hashSync('RoleTestPassword!123', 4);

for (const role of roles) {
  test(`${role}: password sign-in follows the correct OTP policy`, async () => {
    const service = Object.create(PlatformAuthService.prototype);
    const user = {id:'user',email:'role@example.invalid',role,active:true,passwordHash};
    service.users = {findOne:async () => user};
    service.config = {get:() => undefined};
    let codes=0, sessions=0;
    service.codes = {start:async () => {codes++;return {otpRequired:true};}};
    service.completeSignIn = async (u,context) => {assert.equal(u,user);assert.equal(context.ip,'test');sessions++;return {accessToken:'session',user:u};};
    const result = await service.login({email:user.email,password:'RoleTestPassword!123'}, {ip:'test'});
    assert.equal(codes,staff.includes(role)?0:1);assert.equal(sessions,staff.includes(role)?1:0);
    assert.equal(!!result.accessToken,staff.includes(role));
    let failures=0;service.recordLogin = async event => {assert.equal(event.success,false);failures++;};
    await assert.rejects(service.login({email:user.email,password:'wrong'},{}), /incorrect/);
    user.active=false;
    await assert.rejects(service.login({email:user.email,password:'RoleTestPassword!123'},{}), /incorrect/);
    assert.equal(failures,2);assert.equal(codes,staff.includes(role)?0:1);
  });
}
function fixture(role,kind,handler,options={}) {
  const user={id:'user',email:'role@example.invalid',role,active:true,tokenVersion:2,...options};
  const jwt={verifyAsync:async()=>({sub:user.id,typ:'platform',role:'platform_super_admin',tokenVersion:2})};
  const users={findOne:async()=>user};
  const request={headers:{authorization:'Bearer token'},params:{kind}};
  return {jwt,users,context:{getHandler:()=>handler,switchToHttp:()=>({getRequest:()=>request})}};
}
for(const role of roles) {
  test(`${role}: cross-dashboard API boundaries`,async()=>{
    for(const kind of ['sales','marketing','finance']) {
      const f=fixture(role,kind);
      const check=new PlatformBusinessGuard(f.jwt,f.users).canActivate(f.context);
      if(role==='platform_super_admin'||role===`platform_${kind}`)assert.equal(await check,true);
      else await assert.rejects(check,/cannot access/);
    }
    for(const method of ['accounts','account','setStatus','grant','remove','organizations','setOrganizationStatus','setOrganizationCommission','adjustOrganizationCredits','overview','logins','payments']) {
      const f=fixture(role,undefined,PlatformAdminController.prototype[method]);
      const check=new PlatformAccountsGuard(f.jwt,f.users).canActivate(f.context);
      const allowed=role==='platform_super_admin'||role==='platform_accounts'&&['accounts','account','setStatus','grant','remove'].includes(method);
      if(allowed)assert.equal(await check,true);else await assert.rejects(check,/cannot access/);
    }
  });
}
test('Accounts CSV cannot export payment, organiser or sign-in records',async()=>{
 for(const kind of ['accounts','payments','organizations','logins']) {
  const f=fixture('platform_accounts',kind,PlatformAdminController.prototype.exportCsv);
  const check=new PlatformAccountsGuard(f.jwt,f.users).canActivate(f.context);
  if(kind==='accounts')assert.equal(await check,true);else await assert.rejects(check,/cannot access/);
 }
});
test('inactive and revoked sessions fail before dashboard authorization',async()=>{
 for(const opts of [{active:false},{tokenVersion:3}]){
  const f=fixture('platform_sales','sales',undefined,opts);
  await assert.rejects(new PlatformBusinessGuard(f.jwt,f.users).canActivate(f.context));
 }
});
test('business provisioning never promotes or resets an existing user',async()=>{
 const s=Object.create(PlatformAuthService.prototype);let writes=0;
 s.users={findOne:async()=>({role:'owner'}),save:async()=>{writes++;}};
 s.config=new ConfigService({PLATFORM_SALES_EMAIL:'sales@example.invalid',PLATFORM_SALES_PASSWORD:'LongPassword123!'});
 await assert.rejects(s.ensureBusinessAccounts(),/another account role/);assert.equal(writes,0);
 s.users.findOne=async()=>({role:'platform_sales'});await s.ensureBusinessAccounts();assert.equal(writes,0);
});
