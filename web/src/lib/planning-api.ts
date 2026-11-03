'use client';
import {API_URL} from './config';
import {clearPlatformSession,readPlatformToken} from './platform-session';
import type {PlanningKind} from './planning-fields';
export type PlanningRecord={id:string;tenantId:string|null;kind:PlanningKind;data:Record<string,string|number>;shared:boolean;version:number;createdAt:string;updatedAt:string};
export type PlanningSnapshot={records:PlanningRecord[];weddings:Array<{id:string;name:string;weddingDate:string|null}>;people:Array<{id:string;fullName:string;role:string}>;responses:Array<{id:string;recordId:string;recordVersion:number;userId:string;action:string;name:string|null;comment:string|null;createdAt:string}>;legacyTasks:Array<{id:string;title:string;tenantId:string;assigneeId:string|null;dueAt:string|null;completedAt:string|null;source:string;createdAt:string;weddingName:string|null}>;canEdit:boolean;canManageLeads:boolean;truncated:boolean};
async function call<T>(path:string,init:RequestInit={}):Promise<T>{
 const response=await fetch(`${API_URL}/platform/planning${path}`,{...init,cache:'no-store',headers:{...(init.body instanceof FormData?{}:{'Content-Type':'application/json'}),Authorization:`Bearer ${readPlatformToken()??''}`,...init.headers}});
 if(!response.ok){if(response.status===401)clearPlatformSession();const body=await response.json().catch(()=>null);throw new Error(Array.isArray(body?.message)?body.message.join(', '):body?.message??'Could not complete this planning action');}
 return response.json() as Promise<T>;
}
export const planningApi={
 list:(tenantId?:string)=>call<PlanningSnapshot>(tenantId?`?tenantId=${encodeURIComponent(tenantId)}`:''),
 save:(kind:PlanningKind,data:Record<string,unknown>,tenantId?:string,shared=false,record?:PlanningRecord)=>call<PlanningRecord>(record?`/${record.id}`:'',{method:record?'PATCH':'POST',body:JSON.stringify({kind,data,tenantId,shared,version:record?.version})}),
 remove:(record:PlanningRecord)=>call<{deleted:boolean}>(`/${record.id}?version=${record.version}`,{method:'DELETE'}),
 respond:(record:PlanningRecord,action:string,name?:string,comment?:string)=>call<PlanningRecord>(`/${record.id}/respond`,{method:'POST',body:JSON.stringify({action,version:record.version,name,comment})}),
 checklist:(tenantId:string)=>call<{created:number}>(`/weddings/${tenantId}/checklist`,{method:'POST'}),
 importGuests:(tenantId:string,csv:string)=>call<{created:number}>('/guests/import',{method:'POST',body:JSON.stringify({tenantId,csv})}),
 upload:(body:FormData)=>call<PlanningRecord>('/files/upload',{method:'POST',body}),
 download:async(record:PlanningRecord)=>{const response=await fetch(`${API_URL}/platform/planning/files/${record.id}/download`,{headers:{Authorization:`Bearer ${readPlatformToken()??''}`}});if(!response.ok)throw new Error('Could not download this file');const url=URL.createObjectURL(await response.blob());const a=document.createElement('a');a.href=url;a.download=String(record.data.originalName??record.data.title);document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);},
};
