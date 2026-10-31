import {PlanningPage} from '@/components/platform/PlanningPage';
export const metadata={title:'Wedding planning workspace | Wedding Studio'};
export default async function Page({params}:{params:Promise<{id:string}>}){const {id}=await params;return <PlanningPage tenantId={id}/>;}
