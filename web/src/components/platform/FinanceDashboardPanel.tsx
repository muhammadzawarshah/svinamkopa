'use client';

import {useEffect,useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {ArrowDownToLine,ArrowUpRight,BarChart3,CalendarDays,CheckCircle2,ChevronDown,Info,BadgePercent,CreditCard,Landmark,Receipt,RefreshCw,RotateCcw,Wallet} from 'lucide-react';
import {useLang} from '@/components/LanguageProvider';
import {platformApi} from '@/lib/platform-api';
import {translateUiText} from '@/lib/platform-i18n';
import {reportCsv,type BusinessReport} from '@/lib/business-dashboard';
import styles from './SalesDashboardPanel.module.css';
import finance from './FinanceDashboardPanel.module.css';

function rangeFor(days:number,currency='EUR'){
 const now=new Date(),end=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate());
 return {from:new Date(end-(days-1)*86400000).toISOString().slice(0,10),to:new Date(end).toISOString().slice(0,10),currency};
}
const icons=[Wallet,RotateCcw,BadgePercent,Landmark];
export function FinanceDashboardPanel({management=true}:{management?:boolean}){
 const {lang}=useLang(),lv=lang==='lv',locale=lv?'lv-LV':'en-IE';
 const text=(en:string,la:string)=>lv?la:en;
 const [filters,setFilters]=useState(()=>rangeFor(30)),[draft,setDraft]=useState(filters);
 const [report,setReport]=useState<BusinessReport|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
 const [day,setDay]=useState<string|null>(null);
 const picker=useRef<HTMLDetailsElement>(null);
 useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');setReport(null);setDay(null);
  void platformApi.businessDashboard('finance',filters,controller.signal).then(data=>{if(!controller.signal.aborted)setReport(data);}).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Could not load dashboard.');}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>controller.abort();
 },[filters,refresh]);
 useEffect(()=>{
  const close=(e:PointerEvent)=>{if(picker.current&&!picker.current.contains(e.target as Node))picker.current.open=false;};
  const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'&&picker.current?.open){picker.current.open=false;picker.current.querySelector('summary')?.focus();}};
  document.addEventListener('pointerdown',close);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',escape);};
 },[]);
 const money=(value:number)=>new Intl.NumberFormat(locale,{style:'currency',currency:report?.currency??filters.currency,minimumFractionDigits:2,maximumFractionDigits:2}).format(value/100);
 function reportMoney(value:string|number){const match=String(value).match(/^([A-Z]{3})\s+(-?\d+(?:\.\d+)?)$/);return match?new Intl.NumberFormat(locale,{style:'currency',currency:match[1],minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(match[2])):String(value);}
 const shortDate=(value:string)=>new Date(value+'T12:00:00Z').toLocaleDateString(locale,{month:'short',day:'numeric',timeZone:'UTC'});
 const number=(value:number)=>new Intl.NumberFormat(locale).format(value);
 const labels=[text('Retained receipts','Saglab\u0101tie ie\u0146\u0113mumi'),text('Refunded purchases','Atmaks\u0101tie pirkumi'),text('Commissions','Komisijas'),text('After commissions','P\u0113c komisij\u0101m')];
 const captions=[text('Paid purchases, refunds excluded','Apmaks\u0101tie pirkumi bez atmaks\u0101m'),text('Original value of refunded purchases','Atmaks\u0101to pirkumu s\u0101kotn\u0113j\u0101 v\u0113rt\u012bba'),text('On paid wedding packages','Par apmaks\u0101taj\u0101m k\u0101zu pakotn\u0113m'),text('Before fees, taxes and expenses','Pirms maks\u0101jumu izmaks\u0101m, nodok\u013ciem un izdevumiem')];
 function preset(days:number){const next=rangeFor(days,filters.currency);setFilters(next);setDraft(next);if(picker.current)picker.current.open=false;}
 function apply(e:FormEvent){e.preventDefault();setFilters({...draft});if(picker.current)picker.current.open=false;}
 function exportReport(){if(!report)return;const url=URL.createObjectURL(new Blob([reportCsv(report)],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download=`finance-${report.from}-${report.to}-${report.currency}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 const currencies=[...new Set(['EUR',filters.currency,...(report?.currencies??[])])].sort();
 const revenue=report?.metrics[0]?.value??0;
 const providers=report?.tables.find(table=>table.title==='Provider reconciliation');
 const orders=(providers?.rows??[]).reduce((sum,row)=>sum+Number(row[1]),0);
 const peak=Math.max(1,...(report?.trend.map(d=>d.value)??[]));
 const selected=report?.trend.find(d=>d.date===day);
 const statusTotal=(report?.breakdown??[]).reduce((sum,row)=>sum+row.value,0);
 const transactions=report?.tables.find(t=>t.title.startsWith('Recent transactions'));
 return <section className={styles.dashboard} aria-label={text('Finance analytics','Finan\u0161u anal\u012btika')} data-no-translate="true">
  <div className={styles.toolbar}>
   <div className={styles.ranges} role="group" aria-label={text('Date range','Datumu diapazons')}>{[7,30,90].map(days=>{const r=rangeFor(days,filters.currency);return <button type="button" key={days} aria-pressed={filters.from===r.from&&filters.to===r.to} disabled={loading} onClick={()=>preset(days)}>{days} {text('days','dienas')}</button>;})}</div>
   <div className={styles.tools}>
    <details ref={picker} className={styles.picker}><summary><CalendarDays size={15}/><span>{shortDate(filters.from)} - {shortDate(filters.to)}</span><ChevronDown size={14}/></summary><form onSubmit={apply}><h3>{text('Custom date range','Piel\u0101gots datumu diapazons')}</h3><label>{text('From','No')}<input type="date" required value={draft.from} max={draft.to} onChange={e=>setDraft({...draft,from:e.target.value})}/></label><label>{text('To','L\u012bdz')}<input type="date" required value={draft.to} min={draft.from} max={rangeFor(1).to} onChange={e=>setDraft({...draft,to:e.target.value})}/></label><div><small>{text('Dates use UTC','Datumi ir UTC laika josl\u0101')}</small><button type="submit" className={styles.apply} disabled={loading}>{text('Apply','Lietot')}</button></div></form></details>
    <select aria-label={text('Currency','Val\u016bta')} value={filters.currency} disabled={loading} onChange={e=>{setFilters({...filters,currency:e.target.value});setDraft({...draft,currency:e.target.value});}}>{currencies.map(c=><option key={c}>{c}</option>)}</select>
    <button type="button" className={styles.iconButton} disabled={loading} onClick={()=>setRefresh(n=>n+1)} aria-label={text('Refresh finance','Atjaunot finan\u0161u datus')} title={text('Refresh','Atjaunot')}><RefreshCw size={16} className={loading?styles.spinning:undefined}/></button>
    <button type="button" className={styles.export} disabled={!report||loading} onClick={exportReport}><ArrowDownToLine size={15}/>{text('Export CSV','Eksport\u0113t CSV')}</button>
   </div>
  </div>
  {error&&<div role="alert" className={styles.error}><strong>{text('Unable to load finance','Neizdev\u0101s iel\u0101d\u0113t finan\u0161u datus')}</strong><p>{translateUiText(lang,error)}</p><button type="button" onClick={()=>setRefresh(n=>n+1)}>{text('Try again','M\u0113\u0123in\u0101t v\u0113lreiz')}</button></div>}
  {(loading||report)&&<>
  <div className={styles.metrics} aria-busy={loading}>{[0,1,2,3].map(index=>{const metric=report?.metrics[index],Icon=icons[index];return <article key={index} className={`${styles.metric} ${index===0?styles.primaryMetric:''}`}><div className={styles.metricTop}><span className={styles.metricIcon}><Icon size={17}/></span><span className={styles.metricLabel}>{labels[index]}</span>{metric&&<button type="button" className={styles.help} title={translateUiText(lang,metric.hint)} aria-label={`${labels[index]}: ${translateUiText(lang,metric.hint)}`}><Info size={13}/></button>}</div>{metric?<strong title={metric.format==='money'?money(metric.value):undefined}>{metric.format==='money'?money(metric.value):metric.format==='percent'?`${new Intl.NumberFormat(locale,{minimumFractionDigits:1,maximumFractionDigits:1}).format(metric.value)}%`:number(metric.value)}</strong>:<span className={styles.skeleton} aria-label={text('Loading','Iel\u0101d\u0113')}/>}<span className={styles.metricCaption}>{captions[index]}</span></article>;})}</div>
  <div className={styles.charts}>
   <article className={styles.card}>
    <div className={styles.cardHeading}><div><h2>{text('Receipts overview','Ie\u0146\u0113mumu p\u0101rskats')}</h2><p>{text('Retained receipts by purchase date','Saglab\u0101tie ie\u0146\u0113mumi p\u0113c pirkuma datuma')}</p></div><span className={styles.currencyTag}>{filters.currency}</span></div>
    <div className={styles.chartHeading}><strong>{report?money(revenue):'--'}</strong><span>{selected?`${shortDate(selected.date)} | ${money(selected.value)}`:report?`${number(orders)} ${text('paid orders','apmaks\u0101ti pas\u016bt\u012bjumi')}`:text('Loading...','Iel\u0101d\u0113...')}</span></div>
    <div className={styles.chartArea}>
     {loading?<div className={styles.loadingChart}><span className={styles.skeleton}/></div>:report&&revenue===0?<div className={styles.noSales}><span><BarChart3 size={23}/></span><strong>{text('No retained receipts in this period','\u0160aj\u0101 period\u0101 nav saglab\u0101to ie\u0146\u0113mumu')}</strong><p>{text('Choose another date range to see earlier payments.','Izv\u0113lieties citu datumu diapazonu, lai skat\u012btu agr\u0101kos maks\u0101jumus.')}</p></div>:report&&<div className={styles.plotScroll}><div className={styles.plot} role="group" aria-label={text('Daily retained receipts','Dienas saglab\u0101tie ie\u0146\u0113mumi')} style={{minWidth:Math.max(180,report.trend.length*4)}}>{report.trend.map(d=><button type="button" className={styles.bar} key={d.date} aria-label={`${shortDate(d.date)}: ${money(d.value)}`} aria-pressed={day===d.date} title={`${shortDate(d.date)}: ${money(d.value)}`} onMouseEnter={()=>setDay(d.date)} onFocus={()=>setDay(d.date)} onClick={()=>setDay(d.date)} data-zero={d.value===0||undefined} style={{height:`${Math.max(1,d.value/peak*100)}%`}}/>)}</div></div>}
    </div>
    <div className={styles.axis}><span>{shortDate(filters.from)}</span><span>{shortDate(filters.to)}</span></div>
   </article>
   <article className={`${styles.card} ${finance.statusCard}`}>
    <div className={styles.cardHeading}><div><h2>{text('Payment status','Maks\u0101jumu statuss')}</h2><p>{text('Purchase amounts by current status','Pirkumu summas p\u0113c pa\u0161reiz\u0113j\u0101 statusa')}</p></div><CreditCard size={18}/></div>
    {loading?<div className={styles.loadingChart}><span className={styles.skeleton}/></div>:<div className={finance.statuses}>{(report?.breakdown??[]).map(row=><div key={row.label} className={finance.status} data-payment-state={row.label.toLowerCase()}><div><span><i/>{row.label==='Paid'?text('Paid','Apmaks\u0101ts'):row.label==='Refunded'?text('Refunded','Atmaks\u0101ts'):row.label==='Pending'?text('Pending','Gaida apmaksu'):translateUiText(lang,row.label)}</span><strong>{money(row.value)}</strong></div><progress value={row.value} max={Math.max(1,statusTotal)} aria-label={row.label}/></div>)}</div>}
    <p className={finance.statusNote}>{text('Pending purchases are not receipts.','Neapmaks\u0101tie pirkumi nav ie\u0146\u0113mumi.')}</p>
   </article>
  </div>
  {!!providers?.rows.length&&<section className={finance.providerSection} aria-label={text('Payment providers','Maks\u0101jumu pakalpojumu sniedz\u0113ji')}>
   <div className={finance.providerHeading}><h2>{text('Payment providers','Maks\u0101jumu pakalpojumu sniedz\u0113ji')}</h2><span>{text('Reconciliation','Sal\u012bdzin\u0101\u0161ana')}</span></div>
   <div className={finance.providers}>{providers.rows.map(row=><article key={String(row[0])} className={finance.provider}><header><span className={finance.providerIcon}><CreditCard size={17}/></span><h3>{String(row[0])==='paypal'?'PayPal':String(row[0])==='stripe'?'Stripe':String(row[0])}</h3><span>{number(Number(row[1]))} {text('paid orders','apmaks\u0101ti pas\u016bt\u012bjumi')}</span></header><dl><div><dt>{text('Retained receipts','Saglab\u0101tie ie\u0146\u0113mumi')}</dt><dd>{reportMoney(row[2])}</dd></div><div><dt>{text('Commission','Komisija')}</dt><dd>{reportMoney(row[3])}</dd></div><div className={finance.providerNet}><dt>{text('After commissions','P\u0113c komisij\u0101m')}</dt><dd>{reportMoney(row[4])}</dd></div></dl></article>)}</div>
  </section>}
  <article className={`${styles.card} ${styles.transactionCard}`}>
   <div className={styles.transactionHeading}><div><span className={styles.receiptIcon}><Receipt size={18}/></span><h2>{text('Recent transactions','Jaun\u0101kie dar\u012bjumi')}{!!transactions?.rows.length&&<span className={styles.rowCount}>{transactions.rows.length}</span>}</h2></div>{management&&<Link href="/superadmin/payments">{text('View all','Skat\u012bt visus')}<ArrowUpRight size={14}/></Link>}</div>
   {loading?<div className={styles.loadingTransactions}><span className={styles.skeleton}/></div>:!transactions?.rows.length?<div className={styles.noTransactions}><span><Receipt size={23}/></span><div><h3>{text('No transactions in this period','\u0160aj\u0101 period\u0101 nav dar\u012bjumu')}</h3><p>{text('New checkouts and payments will be listed here.','\u0160eit b\u016bs redzamas jaun\u0101s apmaksas un maks\u0101jumi.')}</p></div></div>:<div className={styles.tableScroll} tabIndex={0} role="region" aria-label={text('Recent transactions','Jaun\u0101kie dar\u012bjumi')}><table><caption>{text('Latest 50 transactions, purchase dates in UTC','P\u0113d\u0113jie 50 dar\u012bjumi, pirkumu datumi UTC')}</caption><thead><tr>{transactions.columns.map((column,i)=><th key={column} scope="col" className={i===4?styles.amountColumn:undefined}>{translateUiText(lang,column==='Purchase date (UTC)'?'Date':column)}</th>)}</tr></thead><tbody>{transactions.rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j} className={j===4?styles.amountColumn:undefined}>{j===0?<span className={styles.account}><span aria-hidden="true">{String(cell).split(/\s+/).map(s=>s[0]).slice(0,2).join('').toUpperCase()}</span><strong>{cell}</strong></span>:j===3?<span className={styles.badge} data-status={String(cell)}>{String(cell)==='paid'&&<CheckCircle2 size={12}/>} {String(cell)==='paid'?text('Paid','Apmaks\u0101ts'):String(cell)==='pending'?text('Pending','Gaida apmaksu'):String(cell)==='failed'?text('Failed','Neizdev\u0101s'):String(cell)==='refunded'?text('Refunded','Atmaks\u0101ts'):translateUiText(lang,String(cell))}</span>:j===1?translateUiText(lang,String(cell)):cell}</td>)}</tr>)}</tbody></table></div>}
  </article>
  </>}
  <div className={styles.reportFoot}><span role="status">{loading?text('Updating report...','Atjaunina p\u0101rskatu...'):report?`${text('Updated','Atjaunots')} ${new Date(report.generatedAt).toLocaleTimeString(locale,{hour:'2-digit',minute:'2-digit'})} | UTC`:text('Report unavailable','P\u0101rskats nav pieejams')}</span>{report&&<details><summary><Info size={13}/>{text('Report details','P\u0101rskata inform\u0101cija')}</summary><ul>{report.notes.map(note=><li key={note}>{translateUiText(lang,note)}</li>)}</ul></details>}</div>
 </section>;
}
