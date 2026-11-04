require('reflect-metadata');
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {DataSource}=require('typeorm');
const {MeetingsService,meetingReminder,meetingConfirmation}=require('../dist/platform/meetings/meetings.service');
const {ensureMeetingsSchema}=require('../dist/platform/meetings/meetings.schema');
const schema='meeting_test_'+randomUUID().replaceAll('-','');
let db,bootstrap,service;const messages=[],confirmations=[];const mail={configured:true,send:async message=>{(message.subject.startsWith('Meeting booking confirmation')?confirmations:messages).push(message);return {sent:true};}};
const now=new Date();const future=new Date(now.getTime()+3600000);const due=new Date(now.getTime()+7200000);
const owner={id:randomUUID(),role:'organizer_owner',organizationId:randomUUID()};
const other={id:randomUUID(),role:'organizer_owner',organizationId:randomUUID()};
const input=(extra={})=>({requestId:randomUUID(),email:'guest@example.invalid',title:'Venue consultation',startsAt:future.toISOString(),timeZone:'Europe/Riga',language:'en',...extra});
before(async()=>{const url=process.env.TEST_DATABASE_URL;assert.ok(url);assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(url).hostname));bootstrap=await new DataSource({type:'postgres',url}).initialize();await bootstrap.query(`CREATE SCHEMA "${schema}"`);db=await new DataSource({type:'postgres',url,schema,extra:{options:`-c search_path=${schema},public`}}).initialize();await db.query('CREATE TABLE organizations(id uuid PRIMARY KEY,"ownerUserId" uuid,name text,status text)');for(const user of [owner,other])await db.query('INSERT INTO organizations VALUES($1,$2,$3,$4)',[user.organizationId,user.id,'Preview <Studio>','active']);await ensureMeetingsSchema(db);service=new MeetingsService(db,mail);});
after(async()=>{if(db?.isInitialized)await db.destroy();if(bootstrap?.isInitialized){await bootstrap.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);await bootstrap.destroy();}});
async function reset(){await db.query('TRUNCATE organizer_meetings');messages.length=0;confirmations.length=0;mail.configured=true;mail.send=async message=>{(message.subject.startsWith('Meeting booking confirmation')?confirmations:messages).push(message);return {sent:true};};}
test('booking emails one immediate confirmation and repeated save is idempotent',async()=>{await reset();const data=input({email:'Guest@Example.invalid'});const rows=await Promise.all(Array.from({length:5},()=>service.create(owner,data,now)));assert.equal(new Set(rows.map(r=>r.id)).size,1);assert.equal(rows[0].email,'guest@example.invalid');assert.equal(messages.length,0);assert.equal(confirmations.length,1);assert.ok(rows[0].confirmationSentAt);assert.match(confirmations[0].text,/has been booked/);assert.match(confirmations[0].text,/Europe\/Riga/);assert.equal(confirmations[0].to,'guest@example.invalid');assert.equal((await service.list(owner)).meetings.length,1);await assert.rejects(()=>service.create(owner,{...data,email:'other@example.invalid'},now));});
test('worker sends at the meeting time once under concurrent sweeps and retries',async()=>{await reset();await service.create(owner,input(),now);assert.equal(await service.sweep(now),0);const second=new MeetingsService(db,mail);await Promise.all([service.sweep(due),second.sweep(due)]);assert.equal(messages.length,1);assert.match(messages[0].text,/Preview <Studio>/);assert.match(messages[0].text,/Europe\/Riga/);assert.equal(messages[0].to,'guest@example.invalid');assert.equal(await service.sweep(due),0);assert.ok((await service.list(owner)).meetings[0].reminderSentAt);});
test('cancelled meetings never send a reminder and cancellation is idempotent',async()=>{await reset();const row=await service.create(owner,input(),now);await service.cancel(owner,row.id,now);await service.cancel(owner,row.id,now);assert.equal(await service.sweep(due),0);assert.equal(messages.length,0);});
test('provider failure stays pending, retries after its backoff, and recovers after restart',async()=>{await reset();await service.create(owner,input(),now);mail.send=async()=>({sent:false});await service.sweep(due);assert.equal((await service.list(owner)).meetings[0].attempts,1);mail.send=async message=>{(message.subject.startsWith('Meeting booking confirmation')?confirmations:messages).push(message);return {sent:true};};assert.equal(await service.sweep(due),0);const restarted=new MeetingsService(db,mail);assert.equal(await restarted.sweep(new Date(due.getTime()+31000)),1);assert.equal(messages.length,1);});
test('missing email setup does not mark delivery as sent',async()=>{await reset();await service.create(owner,input(),now);mail.configured=false;assert.equal(await service.sweep(due),0);const result=await service.list(owner);assert.equal(result.emailConfigured,false);assert.equal(result.meetings[0].reminderSentAt,null);assert.equal(result.meetings[0].attempts,0);});
test('staff and couples cannot manage meetings and another owner cannot read or cancel them',async()=>{await reset();const row=await service.create(owner,input(),now);for(const role of ['organizer_staff','owner','client','platform_super_admin'])await assert.rejects(()=>service.create({...owner,role},input(),now));assert.equal((await service.list(other)).meetings.length,0);await assert.rejects(()=>service.cancel(other,row.id,now));});
test('past times, invalid email, invalid timezone and unzoned dates are rejected',async()=>{await reset();for(const patch of [{startsAt:now.toISOString()},{email:'invalid'},{timeZone:'invalid/zone'},{startsAt:'2027-02-01T12:00:00'},{requestId:'------------------------------------'}])await assert.rejects(()=>service.create(owner,input(patch),now));assert.equal((await service.list(owner)).meetings.length,0);});
test('suspended organisations do not send reminders',async()=>{await reset();await service.create(owner,input(),now);await db.query(`UPDATE organizations SET status='suspended' WHERE id=$1`,[owner.organizationId]);try{assert.equal(await service.sweep(due),0);assert.equal(messages.length,0);}finally{await db.query(`UPDATE organizations SET status='active' WHERE id=$1`,[owner.organizationId]);}});
test('email escapes HTML content and uses the saved Latvian locale and timezone',()=>{const message=meetingReminder({...input({title:'<img src=x onerror=alert(1)>'}),organizerName:'<Studio>',id:randomUUID()});assert.ok(!message.html.includes('<img src=x'));assert.ok(message.html.includes('&lt;Studio&gt;'));assert.ok(message.html.includes('/brand/email-logo.jpg'));const lv=meetingReminder({...input({language:'lv'}),organizerName:'Studio',id:randomUUID()});assert.ok(lv.subject.startsWith('Tik\u0161an\u0101s'));assert.ok(!lv.subject.includes('?'));});

// A local-only SMTP sink exercises the actual Nodemailer delivery path.
async function smtpInbox(failures=0) {
  const net=require('node:net');
  const received=[];
  const sockets=new Set();
  const server=net.createServer(socket=>{
    sockets.add(socket);socket.on('close',()=>sockets.delete(socket));socket.on('error',()=>{});
    socket.setTimeout(15000,()=>socket.destroy());
    let buffer='',data=false,lines=[],recipients=[];
    const reply=line=>socket.write(line+'\r\n');
    reply('220 localhost SMTP test inbox');
    socket.on('data',chunk=>{
      buffer+=chunk.toString('utf8');
      while(buffer.includes('\r\n')) {
        const end=buffer.indexOf('\r\n'),line=buffer.slice(0,end);buffer=buffer.slice(end+2);
        if(data) {
          if(line!=='.'){lines.push(line.startsWith('..')?line.slice(1):line);continue;}
          data=false;
          if(failures>0){failures--;reply('451 Temporary local test failure');}
          else {received.push({raw:lines.join('\r\n'),recipients:[...recipients],receivedAt:Date.now()});reply('250 Message accepted into local test inbox');}
          lines=[];continue;
        }
        if(/^EHLO|^HELO/i.test(line))socket.write('250-localhost\r\n250-AUTH PLAIN\r\n250 8BITMIME\r\n');
        else if(/^AUTH PLAIN/i.test(line))reply('235 Authentication successful');
        else if(/^MAIL FROM:/i.test(line)){recipients=[];reply('250 OK');}
        else if(/^RCPT TO:/i.test(line)){recipients.push(line);reply('250 OK');}
        else if(/^DATA$/i.test(line)){data=true;lines=[];reply('354 End with a dot');}
        else if(/^QUIT$/i.test(line)){reply('221 Goodbye');socket.end();}
        else reply('250 OK');
      }
    });
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const {MailService}=require('../dist/platform/mail/mail.service');
  const {ConfigService}=require('@nestjs/config');
  const mailer=new MailService(new ConfigService({SMTP_HOST:'127.0.0.1',SMTP_PORT:String(server.address().port),SMTP_USER:'local-test',SMTP_PASS:'local-test',MAIL_FROM:'Preview <preview@example.invalid>'}));
  return {received,mailer,close:async()=>{for(const socket of sockets)socket.destroy();await new Promise(resolve=>server.close(resolve));}};
}
test('real timer delivers a real SMTP message at the due time and never sends a cancelled meeting', {timeout:45000}, async()=>{
  await reset();const inbox=await smtpInbox();const scheduled=new MeetingsService(db,inbox.mailer);
  try {
    const startsAt=new Date(Date.now()+1500).toISOString();
    const meeting=await scheduled.create(owner,input({startsAt}));
    const cancelled=await scheduled.create(owner,input({startsAt,email:'cancelled@example.invalid'}));
    assert.equal(inbox.received.length,2,'Both bookings send an immediate confirmation');
    inbox.received.length=0;
    await scheduled.cancel(owner,cancelled.id);
    scheduled.start();
    await new Promise(resolve=>setTimeout(resolve,250));assert.equal(inbox.received.length,0,'Email must not be sent before the meeting');
    const timeout=Date.now()+40000;
    while(inbox.received.length===0&&Date.now()<timeout)await new Promise(resolve=>setTimeout(resolve,200));
    assert.equal(inbox.received.length,1,'The actual timer must deliver one message');
    const message=inbox.received[0];
    assert.ok(message.receivedAt>=Date.parse(startsAt));
    assert.match(message.recipients.join(' '),/guest@example.invalid/);
    const decoded=message.raw.replace(/=\r\n/g,'').replace(/=([0-9A-F]{2})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)));
    assert.match(decoded,/Subject: Meeting reminder:/);
    assert.match(decoded,/Venue consultation/);
    assert.match(decoded,/Europe\/Riga/);
    assert.match(decoded,/Preview/);
    const state=(await scheduled.list(owner)).meetings.find(row=>row.id===meeting.id);assert.ok(state.reminderSentAt);
    await scheduled.sweep(new Date(Date.now()+120000));assert.equal(inbox.received.length,1,'No resend on a later sweep');
  } finally {scheduled.onModuleDestroy();await inbox.close();}
});
test('actual SMTP confirmation rejection stays pending and retries before the meeting', {timeout:10000}, async()=>{
  await reset();const inbox=await smtpInbox(1);const scheduled=new MeetingsService(db,inbox.mailer);
  try {
    const meeting=await scheduled.create(owner,input());
    assert.equal(inbox.received.length,0);
    assert.equal(meeting.confirmationSentAt,null);
    assert.equal(meeting.confirmationAttempts,1);
    await scheduled.sweep(new Date(Date.now()+31000));
    const state=(await scheduled.list(owner)).meetings.find(row=>row.id===meeting.id);
    assert.ok(state.confirmationSentAt);
    assert.equal(state.reminderSentAt,null);
    assert.equal(inbox.received.length,1);
    const decoded=inbox.received[0].raw.replace(/=\r\n/g,'').replace(/=([0-9A-F]{2})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)));
    assert.match(decoded,/Meeting booking confirmation/);
    assert.match(decoded,/has been booked/);
    await scheduled.sweep(new Date(Date.now()+65000));
    assert.equal(inbox.received.length,1);
  } finally {scheduled.onModuleDestroy();await inbox.close();}
});
test('confirmation safely escapes HTML and supports Latvian date/time copy',()=>{
 const message=meetingConfirmation({...input({title:'<img src=x>'}),organizerName:'<Studio>'});
 assert.ok(!message.html.includes('<img src=x'));assert.ok(message.html.includes('&lt;Studio&gt;'));
 const lv=meetingConfirmation({...input({language:'lv'}),organizerName:'Studio'});
 assert.match(lv.subject,/Tikšanās apstiprinājums/);assert.match(lv.text,/Europe\/Riga/);
});
test('failed confirmations retry after backoff and cancelled bookings do not retry',async()=>{
 await reset();mail.send=async()=>({sent:false});
 const row=await service.create(owner,input(),now);
 assert.equal(row.confirmationSentAt,null);assert.equal(row.confirmationAttempts,1);
 mail.send=async message=>{confirmations.push(message);return {sent:true};};
 await service.sweep(now);assert.equal(confirmations.length,0);
 await service.sweep(new Date(now.getTime()+31000));assert.equal(confirmations.length,1);
 await service.sweep(new Date(now.getTime()+65000));assert.equal(confirmations.length,1);
 mail.send=async()=>({sent:false});const cancelled=await service.create(owner,input(),now);
 await service.cancel(owner,cancelled.id,now);
 mail.send=async message=>{confirmations.push(message);return {sent:true};};
 await service.sweep(new Date(now.getTime()+65000));assert.equal(confirmations.length,1);
});
test('schema migration leaves historical bookings unemailed and new bookings require confirmation',async()=>{
 await reset();
 const old=await service.create(owner,input(),now);
 await db.query('ALTER TABLE organizer_meetings DROP COLUMN "confirmationRequired", DROP COLUMN "confirmationSentAt", DROP COLUMN "confirmationAttempts", DROP COLUMN "confirmationRetryAt"');
 await ensureMeetingsSchema(db);await ensureMeetingsSchema(db);
 confirmations.length=0;
 await service.sweep(new Date(now.getTime()+1000));
 assert.equal(confirmations.length,0);
 const legacy=(await service.list(owner)).meetings.find(row=>row.id===old.id);
 assert.equal(legacy.confirmationRequired,false);assert.equal(legacy.confirmationSentAt,null);
 const fresh=await service.create(owner,input(),now);
 assert.equal(fresh.confirmationRequired,true);assert.ok(fresh.confirmationSentAt);
 assert.equal(confirmations.length,1);
});

test('meeting emails reuse the invitation branding with readable localized details',()=>{
 for(const language of ['en','lv'])for(const render of [meetingReminder,meetingConfirmation]){
  const message=render({...input({language,startsAt:'2026-11-03T12:30:00Z',timeZone:'Asia/Karachi'}),organizerName:'Studio & Co'});
  assert.ok(message.html.startsWith('<!DOCTYPE html>'));
  assert.ok(message.html.includes(`/brand/email-logo.jpg`));
  assert.ok(message.html.includes(`lang="${language}"`));
  assert.ok(message.html.includes('Studio &amp; Co'));
  assert.ok(message.html.includes('17:30'));
  assert.ok(message.html.includes('Asia/Karachi'));
  assert.ok(message.html.includes('Venue consultation'));
  assert.ok(message.html.includes('background:#f4f2ec'));
 }
});
