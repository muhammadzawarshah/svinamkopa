'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import {PlatformShell} from './PlatformShell';
import {PlanningWorkspace} from './PlanningWorkspace';
import {platformApi} from '@/lib/platform-api';
import {isOrganizer,readPlatformToken} from '@/lib/platform-session';
export function PlanningPage({tenantId,mode='workspace',customer=false}:{tenantId?:string;mode?:'workspace'|'overview'|'task'|'calendar'|'lead';customer?:boolean}){
 const router=useRouter();const [ready,setReady]=useState(false),[resolved,setResolved]=useState(tenantId),[error,setError]=useState('');
 useEffect(()=>{let alive=true;if(!readPlatformToken()){router.replace('/login');return;}void platformApi.me().then(me=>{if(!alive)return;if(customer){if(!me.tenant){setError('No wedding is linked to this account yet.');return;}setResolved(me.tenant.id);}else if(!isOrganizer(me.user)){router.replace('/dashboard/planning');return;}setReady(true);}).catch(e=>{if(alive)setError(e.message);});return()=>{alive=false;};},[router,customer]);
 return <PlatformShell><div className="ow"><Link href={customer?'/dashboard':tenantId?`/organizer/weddings/${tenantId}`:'/organizer'} className="ow-back">← {customer?'Your dashboard':tenantId?'Wedding details':'Workspace overview'}</Link>{error?<p className="pf-error" role="alert">{error}</p>:ready?<PlanningWorkspace tenantId={resolved} mode={mode}/>:<p>Loading planning workspace…</p>}</div></PlatformShell>;
}
