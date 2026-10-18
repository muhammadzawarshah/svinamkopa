'use client';
import { Cloud, Download } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { platformApi, type StorageSummary } from '@/lib/platform-api';
export function storageSize(bytes:number) { return bytes>=1_000_000_000?`${(bytes/1_000_000_000).toFixed(2)} GB`:`${(bytes/1_000_000).toFixed(1)} MB`; }
export function CustomerDataPanel({tenantId}:{tenantId:string}) {
 const [data,setData]=useState<StorageSummary|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const load=useCallback(()=>platformApi.storage(tenantId).then(setData).catch(e=>setError(e.message)),[tenantId]);
 useEffect(()=>{void load();},[load]);
 async function download(){setBusy(true);setError('');setMessage('');try{await platformApi.downloadWedding(tenantId);setMessage('Your ZIP download has started. Your online wedding stays unchanged.');}catch(e){setError(e instanceof Error?e.message:'Could not start download');}finally{setBusy(false);}}
 return <section className="pf-card studio-data-panel" style={{marginTop:24}} aria-label="Wedding data and storage">
  <div className="studio-data-heading"><span className="studio-card-icon is-lilac"><Cloud size={23}/></span><div><h2 className="pf-card-title">Your wedding data</h2><p className="pf-card-sub">Unlimited events. Keep a copy of your photos, videos and wedding records.</p></div></div>
  {data?<><p>{storageSize(data.usedBytes)} stored{data.limitBytes!==null?` of ${storageSize(data.limitBytes)}`:' - storage allowance has not been set yet.'}</p>
  {data.reservedBytes>0&&<p className="pf-hint">{storageSize(data.reservedBytes)} reserved for uploads in progress.</p>}
  {data.limitBytes!==null&&<progress aria-label="Storage used" value={Math.min(data.usedBytes+data.reservedBytes,data.limitBytes)} max={data.limitBytes||1} style={{width:'100%',accentColor:'#c52b50'}}/>}
  {data.remainingBytes===0&&<p className="pf-error">Storage allowance reached. Existing data is safe; contact your administrator for more space.</p>}
  {data.canDownload?<button className="pf-btn pf-btn-primary" type="button" disabled={busy} onClick={download}><Download size={16}/>{busy?'Preparing download...':'Download my wedding data (ZIP)'}</button>:<p className="pf-hint">Ask the wedding owner for full access to download all wedding data.</p>}</>:!error&&<p>Loading storage...</p>}
  {error&&<p className="pf-error" role="alert">{error} <button type="button" className="pf-btn pf-btn-sm" onClick={()=>{setError('');void load();}}>Retry</button></p>}
  {message&&<p role="status">{message}</p>}
 </section>;
}
