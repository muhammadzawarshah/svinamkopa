'use client';
import {useEffect,useRef,useState,type FormEvent,useSyncExternalStore} from 'react';
import { useNow } from '@/lib/use-now';
import {translateUiText} from '@/lib/platform-i18n';
import {useRouter} from 'next/navigation';
import {useLang} from '@/components/LanguageProvider';
import {platformApi,type OrganizerMeeting,type MeetingInput} from '@/lib/platform-api';
import {readPlatformToken} from '@/lib/platform-session';
import {PlatformShell} from './PlatformShell';
import {PlanningModal} from './PlanningModal';
import {TaskAssignmentCalendar} from './TaskAssignmentCalendar';
import styles from './OrganizerMeetings.module.css';
const noSubscription=()=>()=>{};
const browserTimeZone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone;
export function OrganizerMeetings(){
 const router=useRouter(),{lang}=useLang(),lv=lang==='lv',now=useNow();
 // The browser's own time zone; empty on the server.
 const zone=useSyncExternalStore(noSubscription,browserTimeZone,()=>'');
 const [rows,setRows]=useState<OrganizerMeeting[]>([]),[email,setEmail]=useState(''),[title,setTitle]=useState(''),[date,setDate]=useState(''),[time,setTime]=useState('');
 const [showForm,setShowForm]=useState(false);
 const [configured,setConfigured]=useState(false),[ready,setReady]=useState(false),[busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const attempt=useRef<MeetingInput|null>(null),alive=useRef(true);
 useEffect(()=>{alive.current=true;if(!readPlatformToken()){router.replace('/login?next=%2Forganizer%2Fmeetings');return;}
  let polling=false;
  async function refresh(){if(polling)return;polling=true;try{const result=await platformApi.meetings();if(alive.current){setRows(result.meetings);setConfigured(result.emailConfigured);}}catch(e){if(alive.current)setError(e instanceof Error?e.message:'Could not load meetings');}finally{polling=false;}}
  void platformApi.me().then(async me=>{if(!alive.current)return;if(me.user.role!=='organizer_owner'){router.replace('/organizer');return;}await refresh();if(alive.current)setReady(true);}).catch(e=>{if(alive.current)setError(e.message);});
  const tick=()=>{if(document.visibilityState==='visible')void refresh();};
  const timer=window.setInterval(tick,30000);window.addEventListener('focus',tick);
  return()=>{alive.current=false;window.clearInterval(timer);window.removeEventListener('focus',tick);};
 },[router]);
 function edit(){attempt.current=null;setNotice('');}
 async function save(event:FormEvent){event.preventDefault();if(busy||!zone)return;setError('');setNotice('');
  const when=new Date(`${date}T${time}`);
  const local=Number.isFinite(when.getTime())?`${when.getFullYear()}-${String(when.getMonth()+1).padStart(2,'0')}-${String(when.getDate()).padStart(2,'0')}T${String(when.getHours()).padStart(2,'0')}:${String(when.getMinutes()).padStart(2,'0')}`:'';
  if(local!==`${date}T${time}`||(!attempt.current&&when.getTime()<=Date.now())){setError(lv?'Izv\u0113lieties der\u012bgu laiku n\u0101kotn\u0113.':'Choose a valid meeting time in the future.');return;}
  const input=attempt.current??{requestId:crypto.randomUUID(),email:email.trim(),title:title.trim()||(lv?'Tik\u0161an\u0101s':'Meeting'),startsAt:when.toISOString(),timeZone:zone,language:lang};attempt.current=input;setBusy('save');
  try{const row=await platformApi.createMeeting(input);if(!alive.current)return;setRows(previous=>[row,...previous.filter(r=>r.id!==row.id)].sort((a,b)=>b.startsAt.localeCompare(a.startsAt)));setEmail('');setTitle('');setDate('');setTime('');attempt.current=null;setShowForm(false);setNotice(row.confirmationSentAt?(lv?'Tikšanās saglabāta. Apstiprinājuma e-pasts nosūtīts.':'Meeting saved. Booking confirmation emailed.'):(lv?'Tikšanās saglabāta. Apstiprinājuma e-pasts gaida nosūtīšanu.':'Meeting saved. Booking confirmation email is pending delivery.'));}
  catch(e){if(alive.current)setError(e instanceof Error?e.message:'Could not save meeting');}finally{if(alive.current)setBusy('');}}
 async function cancel(id:string){if(busy)return;setBusy(id);setError('');setNotice('');try{await platformApi.cancelMeeting(id);if(alive.current)setRows(previous=>previous.map(row=>row.id===id?{...row,status:'cancelled'}:row));}catch(e){if(alive.current)setError(e instanceof Error?e.message:'Could not cancel meeting');}finally{if(alive.current)setBusy('');}}
 const format=(row:OrganizerMeeting)=>new Intl.DateTimeFormat(lv?'lv-LV':'en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:row.timeZone}).format(new Date(row.startsAt));
 return <PlatformShell><div className={styles.page} data-no-translate="true">
  <header className={styles.heading}><div><h1>{lv?'Tik\u0161an\u0101s':'Meetings'}</h1><p>{lv?'Apstiprinājums e-pastā pēc rezervācijas un atgādinājums tikšanās laikā.':'A booking confirmation by email when saved, plus a reminder at the meeting time.'}</p></div>{ready&&<button type="button" className="pf-btn pf-btn-primary" onClick={()=>{setError('');setShowForm(true);}}>{lv?'Izveidot tikšanos':'Create meeting'}</button>}</header>
  {error&&!showForm&&<p role="alert" className="pf-error">{translateUiText(lang,error)}</p>}{notice&&<p role="status" className={styles.notice}>{notice}</p>}
  {!ready?<p role="status">{lv?'Iel\u0101d\u0113...':'Loading...'}</p>:<>
   {!configured&&<p className={styles.warning}>{lv?'Tik\u0161an\u0101s var saglab\u0101t, bet e-pasta pieg\u0101de pa\u0161laik nav pieejama. Sazinieties ar atbalstu.':'Meetings can be saved, but email delivery is currently unavailable. Contact support to enable reminders.'}</p>}
   {showForm&&<PlanningModal title={lv?'Izveidot tikšanos':'Create meeting'} onClose={()=>setShowForm(false)} busy={!!busy}><form className={`planning-form ${styles.form}`} onSubmit={save}>
    {error&&<p role="alert" className="pf-error" style={{gridColumn:'1/-1'}}>{translateUiText(lang,error)}</p>}
    <h2>{lv?'Jauna tik\u0161an\u0101s':'New meeting'}</h2>
    <label>{lv?'E-pasts':'Email'}<input type="email" autoComplete="email" maxLength={160} required value={email} disabled={!!busy} onChange={e=>{setEmail(e.target.value);edit();}}/></label>
    <label>{lv?'Nosaukums (nav oblig\u0101ts)':'Title (optional)'}<input maxLength={160} value={title} disabled={!!busy} onChange={e=>{setTitle(e.target.value);edit();}}/></label>
    <label>{lv?'Datums':'Date'}<input type="date" required value={date} disabled={!!busy} onChange={e=>{setDate(e.target.value);edit();}}/></label>
    <label>{lv?'Laiks':'Time'}<input type="time" required value={time} disabled={!!busy} onChange={e=>{setTime(e.target.value);edit();}}/></label>
    <div className={styles.actions}><small>{lv?'Laika josla':'Time zone'}: {zone}</small><div className={styles.modalButtons}><button type="button" className="pf-btn" disabled={!!busy} onClick={()=>setShowForm(false)}>{lv?'Atcelt':'Cancel'}</button><button className="pf-btn pf-btn-primary" disabled={!!busy||!zone}>{busy==='save'?(lv?'Saglab\u0101...':'Saving...'):(lv?'Saglab\u0101t tik\u0161anos':'Save meeting')}</button></div></div>
   </form></PlanningModal>}
   <section className={styles.list} aria-label={lv?'Saglab\u0101t\u0101s tik\u0161an\u0101s':'Saved meetings'}><h2>{lv?'Tik\u0161an\u0101s':'Your meetings'}</h2>{!rows.length?<p className="pf-empty">{lv?'V\u0113l nav tik\u0161anos.':'No meetings yet.'}</p>:rows.map(row=><article key={row.id} className={`pf-card ${styles.meeting}`}><div><h3>{row.title}</h3><p>{row.email}</p>{row.status!=='cancelled'&&row.confirmationRequired&&<p>{row.confirmationSentAt?(lv?'Apstiprinājums nosūtīts':'Booking confirmation sent'):(lv?'Apstiprinājums gaida nosūtīšanu':'Booking confirmation pending')}</p>}<time dateTime={row.startsAt}>{format(row)} <small>({row.timeZone})</small></time></div><div className={styles.status}><span>{row.status==='cancelled'?(lv?'Atcelta':'Cancelled'):row.reminderSentAt?(lv?'E-pasts nos\u016bt\u012bts':'Email sent'):row.attempts>0?(lv?'Atk\u0101rtoti m\u0113\u0123ina nos\u016bt\u012bt':'Email retry pending'):(lv?'Iepl\u0101nota':'Scheduled')}</span>{row.status==='scheduled'&&!row.reminderSentAt&&new Date(row.startsAt).getTime()>now&&<button className="pf-btn pf-btn-sm" type="button" disabled={!!busy} onClick={()=>void cancel(row.id)}>{lv?'Atcelt':'Cancel'}</button>}</div></article>)}</section>
   <div className={styles.calendar}><TaskAssignmentCalendar tasks={[]} now={now} meetings entries={rows.filter(row=>row.status!=='cancelled').map(row=>({id:row.id,title:row.title,at:row.startsAt,type:row.reminderSentAt?(lv?'E-pasts nosūtīts':'Email sent'):(lv?'Ieplānota':'Scheduled'),wedding:row.email}))}/></div>
  </>}
 </div></PlatformShell>;
}
