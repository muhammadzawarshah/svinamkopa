'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {X} from 'lucide-react';
import {useRouter} from 'next/navigation';
import {useLang} from '@/components/LanguageProvider';
import {translateUiText} from '@/lib/platform-i18n';
import {platformApi} from '@/lib/platform-api';
import {readPlatformToken} from '@/lib/platform-session';
import {euroCents,type BudgetOverview,type WeddingPayment,type WeddingPaymentInput} from '@/lib/organizer-budgets';
import {PlatformShell} from './PlatformShell';
import styles from './OrganizerBudget.module.css';
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
export function OrganizerBudget(){
 const router=useRouter(),{lang}=useLang(),lv=lang==='lv';
 const [data,setData]=useState<BudgetOverview|null>(null),[selected,setSelected]=useState(''),[query,setQuery]=useState(''),[payments,setPayments]=useState<WeddingPayment[]>([]);
 const [budget,setBudget]=useState(''),[value,setValue]=useState(''),[date,setDate]=useState(today),[kind,setKind]=useState<'payment'|'refund'>('payment'),[method,setMethod]=useState('bank'),[note,setNote]=useState('');
 const [ready,setReady]=useState(false),[historyReady,setHistoryReady]=useState(false),[busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const attempt=useRef<WeddingPaymentInput|null>(null),selection=useRef('');
 const dialog=useRef<HTMLDialogElement>(null);
 const [modal,setModal]=useState<'budget'|'payment'|null>(null);
 const wedding=data?.weddings.find(w=>w.id===selected);
 const money=(cents:number)=>new Intl.NumberFormat(lv?'lv-LV':'en-IE',{style:'currency',currency:'EUR'}).format(cents/100);
 const label=(en:string,la:string)=>lv?la:en;
 useEffect(()=>{let active=true;if(!readPlatformToken()){router.replace('/login?next=%2Forganizer%2Fbudget');return;}
  void platformApi.me().then(async me=>{if(me.user.role!=='organizer_owner'){router.replace('/organizer');return;}const result=await platformApi.budgets();if(active){setData(result);setSelected(result.weddings[0]?.id??'');setReady(true);}}).catch(e=>{if(active)setError(e.message);});
  return()=>{active=false;};
 },[router]);
 // Another wedding: clear the form and its history while rendering, then fetch below.
 const [shownWedding,setShownWedding]=useState(selected);
 if(shownWedding!==selected){setShownWedding(selected);setModal(null);setPayments([]);setHistoryReady(false);setNotice('');setError('');setValue('');setNote('');setKind('payment');}
 // The budget field follows the saved total whenever the wedding or its saved version changes.
 const budgetSource=`${wedding?.id}|${wedding?.total}|${wedding?.version}`;
 const [budgetFor,setBudgetFor]=useState<string|null>(null);
 if(budgetFor!==budgetSource){setBudgetFor(budgetSource);setBudget(wedding?.total===null||wedding?.total===undefined?'':(wedding.total/100).toFixed(2));}
 useEffect(()=>{let active=true;selection.current=selected;attempt.current=null;
  if(selected)void platformApi.weddingPayments(selected).then(rows=>{if(active){setPayments(rows);setHistoryReady(true);}}).catch(e=>{if(active)setError(e.message);});
  return()=>{active=false;};
 },[selected]);
 useEffect(()=>{
  if(!modal)return;
  const element=dialog.current;
  if(!element)return;
  const overflow=document.body.style.overflow;
  document.body.style.overflow='hidden';
  element.showModal();
  return()=>{element.close();document.body.style.overflow=overflow;};
 },[modal]);
 function openModal(next:'budget'|'payment'){
  setError('');setNotice('');
  if(next==='budget')setBudget(wedding?.total===null||wedding?.total===undefined?'':(wedding.total/100).toFixed(2));
  setModal(next);
 }
 function closeModal(){if(!busy){setModal(null);setError('');}}
 async function refresh(){const result=await platformApi.budgets();setData(result);const id=selection.current;if(id){const rows=await platformApi.weddingPayments(id);if(selection.current===id){setPayments(rows);setHistoryReady(true);}}}
 function edit(){attempt.current=null;setNotice('');}
 async function saveBudget(e:FormEvent){e.preventDefault();if(!wedding||busy)return;const total=euroCents(budget);if(total===null){setError(label("Enter a valid amount with up to two decimals.","Ievadiet der\u012bgu summu ar ne vair\u0101k k\u0101 div\u0101m z\u012bm\u0113m aiz komata."));return;}
  setBusy('budget');setError('');setNotice('');try{await platformApi.saveWeddingBudget(selected,{total,version:wedding.version});await refresh();setModal(null);setNotice(label("Budget saved.","Bud\u017eets saglab\u0101ts."));}catch(e){setError(e instanceof Error?e.message:'Error');await refresh().catch(()=>{});}finally{setBusy('');}}
 async function addPayment(e:FormEvent){e.preventDefault();if(!wedding||busy)return;const amount=euroCents(value);if(!amount){setError(label("Enter a payment greater than zero.","Ievadiet maks\u0101jumu, kas ir liel\u0101ks par nulli."));return;}
  if(!attempt.current)attempt.current={requestId:crypto.randomUUID(),amount,kind,paidOn:date,method,note:note.trim()};
  setBusy('payment');setError('');setNotice('');try{await platformApi.addWeddingPayment(selected,attempt.current);attempt.current=null;setValue('');setNote('');await refresh();setModal(null);setNotice(label("Payment recorded.","Maks\u0101jums re\u0123istr\u0113ts."));}catch(e){setError(e instanceof Error?e.message:'Error');}finally{setBusy('');}}
 async function voidPayment(id:string){if(busy||!window.confirm(label("Cancel this entry? The payment history will keep a record.","Vai atcelt \u0161o ierakstu? Ieraksts paliks maks\u0101jumu v\u0113stur\u0113.")))return;
  setBusy(id);setError('');setNotice('');try{await platformApi.voidWeddingPayment(selected,id);await refresh();setNotice(label("Entry cancelled.","Ieraksts atcelts."));}catch(e){setError(e instanceof Error?e.message:'Error');}finally{setBusy('');}}
 const methods:{[key:string]:string}={bank:label("Bank transfer","Bankas p\u0101rskait\u012bjums"),cash:label("Cash","Skaidra nauda"),card:label("Card","Karte"),other:label("Other","Cits")};
 return <PlatformShell><div className={styles.page} data-no-translate="true">
  <header className={styles.heading}><h1>{label("Wedding budgets","K\u0101zu bud\u017eeti")}</h1>{ready&&<button className="pf-btn pf-btn-sm" disabled={!!busy} onClick={()=>{setError('');setBusy('refresh');void refresh().catch(e=>setError(e.message)).finally(()=>setBusy(''));}}>{label("Refresh","Atjaunot")}</button>}</header>
  {error&&!modal&&<div className={styles.error} role="alert">{translateUiText(lang,error)}</div>}{notice&&<div className={styles.notice} role="status">{notice}</div>}
  {!ready?<p className={styles.empty}>{label("Loading...","Iel\u0101d\u0113...")}</p>:data&&<>
  <div className={styles.summary}>{[[label("Total budget","Kop\u0113jais bud\u017eets"),data.summary.total],[label("Received","Sa\u0146emts"),data.summary.paid],[label("Remaining","Atlikums"),data.summary.remaining]].map(([title,n])=><div key={title} className={`pf-card ${styles.stat}`}><span>{title}</span><strong>{money(Number(n))}</strong></div>)}</div>
  {!data.weddings.length?<div className="pf-card"><p className={styles.empty}>{label("Create a wedding to start tracking its budget.","Izveidojiet k\u0101zas, lai s\u0101ktu uzskait\u012bt to bud\u017eetu.")}</p></div>:<div className={styles.grid}>
   <section className={`pf-card ${styles.list}`}><h2>{label("Weddings","K\u0101zas")}</h2><input className={styles.search} aria-label={label("Search weddings","Mekl\u0113t k\u0101zas")} placeholder={label("Search weddings","Mekl\u0113t k\u0101zas")} value={query} onChange={e=>setQuery(e.target.value)}/>
    {data.weddings.filter(w=>w.name.toLowerCase().includes(query.toLowerCase())).map(w=><button type="button" key={w.id} className={`${styles.wedding} ${w.id===selected?styles.selected:''}`} disabled={!!busy} aria-pressed={w.id===selected} onClick={()=>setSelected(w.id)}><strong>{w.name}</strong><div className={styles.mini}><span>{label("Received","Sa\u0146emts")}: {money(w.paid)}</span><span>{label("Remaining","Atlikums")}: {w.total===null?'\u2014':money(w.remaining)}</span></div>{w.total===null&&<small>{label("Set budget","Iestat\u012bt bud\u017eetu")}</small>}</button>)}
   </section>
   {wedding&&<section className={`pf-card ${styles.detail}`}>
    <div className={styles.detailHeader}><h2>{wedding.name}</h2><span className={styles.badge}>{wedding.total===null?label("Budget not set","Bud\u017eets nav iestat\u012bts"):wedding.remaining===0?label("Paid in full","Piln\u012bb\u0101 apmaks\u0101ts"):wedding.paid>0?label("Partially paid","Da\u013c\u0113ji apmaks\u0101ts"):label("Unpaid","Nav apmaks\u0101ts")}</span></div>
    <div className={styles.totals}>{[[label("Budget","Bud\u017eets"),wedding.total],[label("Received","Sa\u0146emts"),wedding.paid],[label("Remaining","Atlikums"),wedding.total===null?null:wedding.remaining]].map(([title,n])=><div key={String(title)}><span>{title}</span><strong>{n===null?'\u2014':money(Number(n))}</strong></div>)}</div>
    <div className={styles.progress} aria-hidden="true"><span style={{width:`${wedding.total?Math.min(100,wedding.paid/wedding.total*100):0}%`}}/></div>
    {wedding.overpaid>0&&<p className={styles.overpaid}>{label("Overpaid","P\u0101rmaksa")}: {money(wedding.overpaid)}</p>}
    <div className={styles.toolbar}>
     <button className="pf-btn" type="button" disabled={!!busy} onClick={()=>openModal('budget')}>{wedding.total===null?label("Set budget","Iestat\u012bt bud\u017eetu"):label("Edit budget","Redi\u0123\u0113t bud\u017eetu")}</button>
     {wedding.total!==null&&<button className="pf-btn pf-btn-primary" type="button" disabled={!!busy} onClick={()=>openModal('payment')}>{label("Record payment","Re\u0123istr\u0113t maks\u0101jumu")}</button>}
    </div>
    <div className={styles.history}><h3>{label("Payment history","Maks\u0101jumu v\u0113sture")}</h3>{!historyReady?<p className={styles.empty}>{label("Loading...","Iel\u0101d\u0113...")}</p>:!payments.length?<p className={styles.empty}>{label("No payments yet.","V\u0113l nav maks\u0101jumu.")}</p>:payments.map(p=><article key={p.id} className={`${styles.payment} ${p.voidedAt?styles.voided:''}`}><div><strong>{p.kind==='refund'?'-':''}{money(p.amount)}</strong><small>{p.paidOn.slice(0,10)} | {methods[p.method]} | {p.kind==='refund'?label("Refund","Atmaksa"):label("Payment","Maks\u0101jums")}</small>{p.note&&<p>{p.note}</p>}</div><div className={styles.paymentActions}>{p.voidedAt?<small>{label("Cancelled","Atcelts")}</small>:<button className="pf-btn pf-btn-sm" disabled={!!busy} type="button" onClick={()=>void voidPayment(p.id)}>{label("Cancel entry","Atcelt ierakstu")}</button>}</div></article>)}</div>
   </section>}
  </div>}
  </>}
 {modal&&wedding&&<dialog ref={dialog} className={styles.dialog} aria-labelledby="budget-dialog-title" onCancel={e=>{e.preventDefault();closeModal();}} onClick={e=>{if(e.target!==e.currentTarget)return;const bounds=e.currentTarget.getBoundingClientRect();if(e.clientX<bounds.left||e.clientX>bounds.right||e.clientY<bounds.top||e.clientY>bounds.bottom)closeModal();}}>
  <header className={styles.modalHeader}><div><h2 id="budget-dialog-title">{modal==='payment'?label("Record payment","Re\u0123istr\u0113t maks\u0101jumu"):wedding.total===null?label("Set budget","Iestat\u012bt bud\u017eetu"):label("Edit budget","Redi\u0123\u0113t bud\u017eetu")}</h2><p>{wedding.name}</p></div><button type="button" className="pf-btn pf-btn-icon" aria-label={label("Close","Aizv\u0113rt")} disabled={!!busy} onClick={closeModal}><X size={20}/></button></header>
  {error&&<div className={styles.error} role="alert">{translateUiText(lang,error)}</div>}
  {modal==='budget'?(<form className={styles.budgetForm} onSubmit={saveBudget}><label>{label("Total wedding budget (EUR)","Kop\u0113jais k\u0101zu bud\u017eets (EUR)")}<input autoFocus required inputMode="decimal" value={budget} maxLength={16} disabled={!!busy} onChange={e=>setBudget(e.target.value)} placeholder="0.00"/></label><div className={styles.modalActions}><button className="pf-btn" type="button" disabled={!!busy} onClick={closeModal}>{label("Cancel","Atcelt")}</button><button className="pf-btn pf-btn-primary" disabled={!!busy}>{label("Save budget","Saglab\u0101t bud\u017eetu")}</button></div></form>):(<form className={styles.form} onSubmit={addPayment}>
     <label>{label("Entry type","Ieraksta veids")}<select autoFocus value={kind} disabled={!!busy} onChange={e=>{setKind(e.target.value as 'payment'|'refund');edit();}}><option value="payment">{label("Payment received","Sa\u0146emts maks\u0101jums")}</option><option value="refund">{label("Refund to couple","Atmaksa p\u0101rim")}</option></select></label>
     <label>{label("Amount (EUR)","Summa (EUR)")}<input required inputMode="decimal" maxLength={16} value={value} disabled={!!busy} onChange={e=>{setValue(e.target.value);edit();}} placeholder="0.00"/></label>
     <label>{label("Payment date","Maks\u0101juma datums")}<input required type="date" max={today()} value={date} disabled={!!busy} onChange={e=>{setDate(e.target.value);edit();}}/></label>
     <label>{label("Method","Veids")}<select value={method} disabled={!!busy} onChange={e=>{setMethod(e.target.value);edit();}}>{Object.entries(methods).map(([id,title])=><option key={id} value={id}>{title}</option>)}</select></label>
     <label className={styles.full}>{label("Note (optional)","Piez\u012bme (nav oblig\u0101ta)")}<input maxLength={240} value={note} disabled={!!busy} onChange={e=>{setNote(e.target.value);edit();}}/></label><div className={`${styles.full} ${styles.modalActions}`}><button className="pf-btn" type="button" disabled={!!busy} onClick={closeModal}>{label("Cancel","Atcelt")}</button><button className="pf-btn pf-btn-primary" disabled={!!busy}>{label("Record payment","Re\u0123istr\u0113t maks\u0101jumu")}</button></div>
    </form>)}
 </dialog>}
 </div></PlatformShell>;
}
