require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validate } = require('class-validator');
const { MailboxesService } = require('../dist/platform/mailboxes/mailboxes.service');
const { MailboxesController } = require('../dist/platform/mailboxes/mailboxes.controller');
const { MailboxDto, SendDto } = require('../dist/platform/mailboxes/mailboxes.dto');
const { encryptPassword, decryptPassword, encryptionKey } = require('../dist/platform/mailboxes/mailbox-crypto');
const { PlatformSuperAdminGuard } = require('../dist/platform/auth/platform-super-admin.guard');
const key = encryptionKey('a'.repeat(64));
const box = {id:'box',email:'support@example.com',name:'Support',username:'support@example.com',secret:null,envPrefix:'MAILBOX_SUPPORT'};
function service(rows=[box], values={}) {
  const calls=[];
  const db={ query:async(sql,args)=>{calls.push({sql,args});return rows;} };
  const s = new MailboxesService(db,{get:(k,f)=>values[k] ?? f});
  return {s,calls};
}
test('credentials are randomized, authenticated and bound to mailbox identity',()=>{
  const a=encryptPassword('secret',key,box.email), b=encryptPassword('secret',key,box.email);
  assert.notEqual(a,b);assert.ok(!a.includes('secret'));assert.equal(decryptPassword(a,key,box.email),'secret');
  assert.throws(()=>decryptPassword(a,key,'other@example.com'));
  assert.throws(()=>decryptPassword(a,encryptionKey('b'.repeat(64)),box.email));
  assert.throws(()=>encryptionKey('weak'));
});
test('mailbox listing never returns credentials or environment names',async()=>{
  const {s}=service([{...box,secret:encryptPassword('secret',key,box.email)}],{MAILBOX_ENCRYPTION_KEY:'a'.repeat(64)});
  const [result]=await s.list();assert.equal(result.configured,true);assert.ok(!('secret' in result));assert.ok(!('envPrefix' in result));assert.ok(!JSON.stringify(result).includes('secret'));
});
test('existing environment credentials work and missing credentials report setup required',async()=>{
  const {s}=service([box],{SMTP_SECURITY_USER:box.email,SMTP_SECURITY_PASS:'existing'});
  assert.equal((await s.list())[0].configured,true);
  assert.equal((await service().s.list())[0].configured,false);
  await assert.rejects(service().s.test('box','actor'),/Setup required/);
});
test('all mailbox routes require the platform superadmin guard',()=>{
  assert.ok(Reflect.getMetadata('__guards__',MailboxesController).includes(PlatformSuperAdminGuard));
});
test('validation rejects unsafe ports, invalid email and empty content',async()=>{
  const dto=Object.assign(new MailboxDto(),{email:'invalid',name:'Test',imapHost:'imap.example.com',imapPort:143,smtpHost:'smtp.example.com',smtpPort:25});
  const errors=await validate(dto);assert.ok(errors.some(e=>e.property==='imapPort'));assert.ok(errors.some(e=>e.property==='smtpPort'));assert.ok(errors.some(e=>e.property==='email'));
  // One recipient per field (the compose form uses a single-address email input); the subject may be empty.
  const sendErrors=(await validate(Object.assign(new SendDto(),{to:'a@b.com,c@d.com',subject:'',text:''}))).map(e=>e.property);
  assert.ok(sendErrors.includes('to'));assert.ok(sendErrors.includes('text'));assert.ok(!sendErrors.includes('subject'));
});
test('private IPs and IP literals cannot be mail servers',async()=>{
  const {s}=service();
  for(const host of ['127.0.0.1','10.0.0.1','localhost','::1','mail.example.com/path']) await assert.rejects(s.host(host));
});
test('folder UID validity prevents stale message operations',async()=>{
  const {s}=service();
  await assert.rejects(s.open({mailboxOpen:async()=>({uidValidity:2n})},'INBOX','1'),/Refresh/);
});
test('Sent-copy failure reports success with warning and BCC is envelope-only',async()=>{
  const {s}=service();let sent,raw;
  const client={ list:async()=>[{path:'Sent',specialUse:'\\Sent'}],append:async(path,data)=>{raw=data;throw new Error('unavailable');} };
  s.connect=async(id,fn)=>fn(client,box);
  s.smtp=async()=>({sendMail:async message=>{sent=message;return {rejected:[]};},close(){}});
  const result=await s.send('box',{to:'recipient@example.com',bcc:'hidden@example.com',subject:'Hello',text:'Body'},'actor');
  assert.equal(result.sent,true);assert.match(result.warning,/Do not resend/);
  assert.ok(sent.envelope.to.includes('hidden@example.com'));assert.ok(!raw.toString().includes('Bcc:'));assert.ok(!raw.toString().includes('hidden@example.com'));
});
test('draft saves to Drafts without sending SMTP',async()=>{
  const {s,calls}=service();let appended;
  s.connect=async(id,fn)=>fn({list:async()=>[{path:'Drafts',specialUse:'\\Drafts'}],append:async(...args)=>{appended=args;}},box);
  s.smtp=async()=>{throw new Error('must not send');};
  const result=await s.send('box',{to:'r@example.com',subject:'Draft',text:'Body'},'actor',true);
  assert.equal(result.draft,true);assert.equal(appended[0],'Drafts');assert.deepEqual(appended[2],['\\Draft']);assert.ok(calls.some(c=>c.args?.includes('draft-saved')));
});
test('disconnect removes dashboard link without provider operations',async()=>{
  const {s,calls}=service();await s.remove('box','actor');assert.ok(calls.some(c=>c.sql.startsWith('DELETE FROM platform_mailboxes')));assert.ok(calls.some(c=>c.args?.includes('mailbox-disconnected')));
});
test('Delete moves a message to provider Trash without permanently deleting it',async()=>{
  const {s,calls}=service();let moved;
  const client={capabilities:new Map([['MOVE',true],['UIDPLUS',true]]),enabled:new Set(),mailboxOpen:async()=>({uidValidity:7n}),fetchOne:async()=>({uid:42}),list:async()=>[{path:'Deleted Items',specialUse:'\\Trash'}],messageMove:async(...args)=>{moved=args;return {destination:'Deleted Items'};},messageDelete:async()=>{throw Error('must not permanently delete');}};
  s.connect=async(id,fn)=>fn(client,box);
  await s.action('box','INBOX',42,'7',{action:'trash'},'actor');
  assert.deepEqual(moved,[42,'Deleted Items',{uid:true}]);assert.ok(calls.some(c=>c.args?.includes('trash')));
});
test('Delete creates Trash when the server has no special Trash folder',async()=>{
  const {s}=service();let created,moved;
  s.connect=async(id,fn)=>fn({capabilities:new Map([['MOVE',true],['UIDPLUS',true]]),enabled:new Set(),mailboxOpen:async()=>({uidValidity:7n}),fetchOne:async()=>({uid:42}),list:async()=>[{path:'INBOX',delimiter:'.'}],mailboxCreate:async path=>{created=path;},messageMove:async(uid,path)=>{moved=path;return true;}},box);
  await s.action('box','INBOX',42,'7',{action:'trash'},'actor');assert.equal(created,'INBOX.Trash');assert.equal(moved,'INBOX.Trash');
});
test('permanent deletion is rejected outside Trash and allowed inside it',async()=>{
  const {s}=service();let deleted=0;
  s.connect=async(id,fn)=>fn({capabilities:new Map([['MOVE',true],['UIDPLUS',true]]),enabled:new Set(),mailboxOpen:async()=>({uidValidity:7n}),fetchOne:async()=>({uid:42}),list:async()=>[{path:'Trash',specialUse:'\\Trash'}],messageDelete:async(uid,options)=>{assert.equal(uid,42);assert.equal(options.uid,true);deleted++;return true;}},box);
  await assert.rejects(s.action('box','INBOX',42,'7',{action:'delete'},'actor'),/only allowed from Trash/);assert.equal(deleted,0);
  await s.action('box','Trash',42,'7',{action:'delete'},'actor');assert.equal(deleted,1);
});
test('message operations reject missing or stale messages before mutation',async()=>{
  const {s}=service();let moved=false;
  s.connect=async(id,fn)=>fn({capabilities:new Map([['MOVE',true],['UIDPLUS',true]]),enabled:new Set(),mailboxOpen:async()=>({uidValidity:7n}),fetchOne:async()=>false,messageMove:async()=>{moved=true;}},box);
  await assert.rejects(s.action('box','INBOX',42,'7',{action:'trash'},'actor'),/no longer exists/);assert.equal(moved,false);
  await assert.rejects(s.action('box','INBOX',42,'6',{action:'trash'},'actor'),/Refresh/);assert.equal(moved,false);
});
test('forward includes original attachments and new uploads without sending to original recipients',async()=>{
  const {simpleParser}=require('mailparser');const {s}=service();let sent,source;
  s.connect=async(id,fn)=>fn({list:async()=>[{path:'Sent',specialUse:'\\Sent'}],append:async()=>true},box);
  s.parsed=async(client,folder,uid,validity)=>{source={folder,uid,validity};return {attachments:[{filename:'original.txt',content:Buffer.from('original attachment')}]};};
  s.smtp=async()=>({sendMail:async message=>{sent=message;return {rejected:[]};},close(){}});
  await s.send('box',{to:'destination@example.com',subject:'Fwd: Hello',text:'Forwarded text',forwardUid:'42',forwardFolder:'INBOX',forwardValidity:'7'},'actor',false,[{filename:'new.txt',content:Buffer.from('new attachment')}]);
  assert.deepEqual(source,{folder:'INBOX',uid:42,validity:'7'});
  assert.deepEqual(sent.envelope.to,['destination@example.com']);
  const parsed=await simpleParser(sent.raw);assert.deepEqual(parsed.attachments.map(a=>a.filename),['original.txt','new.txt']);assert.equal(parsed.attachments[0].content.toString(),'original attachment');
});
test('invalid forward source and excessive original attachments are rejected before SMTP',async()=>{
  const {s}=service();let sent=false;
  s.connect=async(id,fn)=>fn({},box);s.smtp=async()=>{sent=true;throw Error('must not send');};
  await assert.rejects(s.send('box',{to:'a@example.com',subject:'Fwd',text:'Hi',forwardUid:'42'},'actor'),/Choose the original/);
  s.parsed=async()=>({attachments:[{filename:'large.bin',content:Buffer.alloc(6*1024*1024)}]});
  await assert.rejects(s.send('box',{to:'a@example.com',subject:'Fwd',text:'Hi',forwardUid:'42',forwardFolder:'INBOX',forwardValidity:'7'},'actor'),/Attachments must/);assert.equal(sent,false);
});
test('folder listing returns unread counts without message content',async()=>{
  const {s}=service();let requested;
  s.connect=async(id,fn)=>fn({list:async options=>{requested=options;return [{path:'INBOX',name:'Inbox',specialUse:'\\Inbox',flags:new Set(),status:{messages:4,unseen:2}}];}},box);
  const folders=await s.folders('box');assert.equal(requested.statusQuery.unseen,true);assert.equal(folders[0].unread,2);assert.equal(folders[0].total,4);
});

test('providers without selective move/delete cannot expunge unrelated emails',async()=>{
  const {s}=service();let deleted=false,moved=false;
  s.connect=async(id,fn)=>fn({capabilities:new Map(),enabled:new Set(),mailboxOpen:async()=>({uidValidity:7n}),fetchOne:async()=>({uid:42}),list:async()=>[{path:'Trash',specialUse:'\\Trash'}],messageDelete:async()=>{deleted=true;return true;},messageMove:async()=>{moved=true;return true;}},box);
  await assert.rejects(s.action('box','Trash',42,'7',{action:'delete'},'actor'),/individual messages safely/);
  await assert.rejects(s.action('box','INBOX',42,'7',{action:'trash'},'actor'),/individual messages safely/);
  assert.equal(deleted,false);assert.equal(moved,false);
});
