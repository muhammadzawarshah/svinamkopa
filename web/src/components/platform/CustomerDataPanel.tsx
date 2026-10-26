'use client';
import { Cloud, Download } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { platformApi, type StorageSummary } from '@/lib/platform-api';
export function storageSize(bytes:number) { return bytes>=1_000_000_000?`${(bytes/1_000_000_000).toFixed(2)} GB`:`${(bytes/1_000_000).toFixed(1)} MB`; }
/** Share of the allowance in use, whole percent. Reserved uploads count: they are about to land. */
export function storagePercent(data:StorageSummary) { if(!data.limitBytes)return data.limitBytes===0?100:0; return Math.min(100,Math.floor((data.usedBytes+data.reservedBytes)/data.limitBytes*100)); }
function StorageMeter({data,billingHref,allowUpgrade}:{data:StorageSummary;billingHref:string;allowUpgrade:boolean}) {
 const percent=storagePercent(data), level=percent>=100?'is-full':percent>=80?'is-warn':'';
 return <div className={`pf-storage-meter ${level}`}>
  <div className="pf-spread"><span>{storageSize(data.usedBytes)} of {storageSize(data.limitBytes??0)} used</span><span className="pf-storage-percent">{percent}%</span></div>
  <div className="pf-storage-bar" role="progressbar" aria-label="Storage used" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><span style={{width:`${percent}%`}}/></div>
  {percent>=100?<p className="pf-error" style={{margin:0}}>Your storage is full. Existing photos are safe, but new uploads are paused — {allowUpgrade && <><a href={billingHref}>upgrade your package</a> for more space.</>}</p>
   :percent>=80?<p className="pf-hint" style={{margin:0}}>Storage is filling up — {storageSize(data.remainingBytes??0)} left. {allowUpgrade && <><a href={billingHref}>Upgrade your package</a> before guests run out of room.</>}</p>
   :<p className="pf-hint" style={{margin:0}}>{storageSize(data.remainingBytes??0)} left on your package.</p>}
 </div>;
}
export function CustomerDataPanel({tenantId,billingHref="#packages",allowUpgrade=true}:{tenantId:string;billingHref?:string;allowUpgrade?:boolean}) {
 const [data,setData]=useState<StorageSummary|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const load=useCallback(()=>platformApi.storage(tenantId).then(setData).catch(e=>setError(e.message)),[tenantId]);
 useEffect(()=>{void load();},[load]);
 async function download(){setBusy(true);setError('');setMessage('');try{await platformApi.downloadWedding(tenantId);setMessage('Your ZIP download has started. Your online wedding stays unchanged.');}catch(e){setError(e instanceof Error?e.message:'Could not start download');}finally{setBusy(false);}}
 return <section id="storage" className="pf-card studio-data-panel" style={{marginTop:24}} aria-label="Wedding data and storage">
  <div className="studio-data-heading"><span className="studio-card-icon is-lilac"><Cloud size={23}/></span><div><h2 className="pf-card-title">Your wedding data</h2><p className="pf-card-sub">Unlimited events. Keep a copy of your photos, videos and wedding records.</p></div></div>
  {data?<>{data.limitBytes===null?<p>{storageSize(data.usedBytes)} stored - storage allowance has not been set yet.</p>:<StorageMeter data={data} billingHref={billingHref} allowUpgrade={allowUpgrade}/>}
  {data.reservedBytes>0&&<p className="pf-hint">{storageSize(data.reservedBytes)} reserved for uploads in progress.</p>}
  {data.canDownload?<button className="pf-btn pf-btn-primary" type="button" disabled={busy} onClick={download}><Download size={16}/>{busy?'Preparing download...':'Download my wedding data (ZIP)'}</button>:<p className="pf-hint">Ask the wedding owner for full access to download all wedding data.</p>}</>:!error&&<p>Loading storage...</p>}
  {error&&<p className="pf-error" role="alert">{error} <button type="button" className="pf-btn pf-btn-sm" onClick={()=>{setError('');void load();}}>Retry</button></p>}
  {message&&<p role="status">{message}</p>}
 </section>;
}
