'use client';
import { useCallback,useEffect,useState } from 'react';
import { platformApi,type WeddingDateAlert } from '@/lib/platform-api';
import { formatDateTime } from '@/lib/format-date';
export function WeddingDateAlerts(){
 const [rows,setRows]=useState<WeddingDateAlert[]>([]),[unread,setUnread]=useState(0),[error,setError]=useState(''),[busy,setBusy]=useState<string|null>(null);
 const load=useCallback(()=>platformApi.weddingDateAlerts().then(data=>{setRows(data.rows);setUnread(data.unread);setError('');}).catch(e=>setError(e.message)),[]);
 useEffect(()=>{void load();const timer=setInterval(()=>{void load();},30000);return()=>clearInterval(timer);},[load]);
 async function read(id:string){setBusy(id);try{await platformApi.readWeddingDateAlert(id);await load();}catch(e){setError(e instanceof Error?e.message:'Could not mark alert as read');}finally{setBusy(null);}}
 return <section className="pf-card" style={{marginTop:20}}><div className="pf-spread"><h2 className="pf-card-title">Wedding date alerts {unread>0&&<span className="pf-tag pf-tag-warn">{unread} unread</span>}</h2><button type="button" className="pf-btn pf-btn-sm" onClick={()=>void load()}>Refresh</button></div>
 {error&&<p role="alert" className="pf-error">{error}</p>}{!rows.length&&!error&&<p className="pf-muted">No wedding date changes.</p>}
 <div aria-live="polite">{rows.map(row=><article key={row.id} style={{padding:'14px 0',borderBottom:'1px solid #ecdde3'}}><div className="pf-spread"><div><strong>{row.weddingName}</strong><p style={{margin:'4px 0'}}>{row.oldDate} &rarr; {row.newDate||'Date cleared'}</p><small>{formatDateTime(row.createdAt)} - wedding data preserved.</small></div>{!row.readAt&&<button className="pf-btn pf-btn-sm" type="button" disabled={busy===row.id} onClick={()=>void read(row.id)}>Mark as read</button>}</div></article>)}</div></section>;
}
