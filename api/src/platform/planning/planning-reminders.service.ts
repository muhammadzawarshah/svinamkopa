import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { NotificationsService } from '../notifications/notifications.service';
@Injectable()
export class PlanningRemindersService implements OnModuleDestroy {
  private timer: NodeJS.Timeout | null=null;
  private running=false;
  private readonly logger=new Logger(PlanningRemindersService.name);
  constructor(private readonly db:DataSource,private readonly notifications:NotificationsService){}
  start(){if(this.timer)return;void this.sweep();this.timer=setInterval(()=>void this.sweep(),60000);this.timer.unref();}
  onModuleDestroy(){if(this.timer)clearInterval(this.timer);this.timer=null;}
  async sweep(now=new Date()){
    if(this.running)return 0;this.running=true;
    try{
      return await this.db.transaction(async manager=>{
        const rows=await manager.query(`SELECT p.*,t.name AS "weddingName",o."ownerUserId" FROM wedding_planning_records p
          LEFT JOIN tenants t ON t.id=p."tenantId" LEFT JOIN organizations o ON o.id=p."organizationId"
          WHERE p."deletedAt" IS NULL AND p.kind IN ('task','decision','appointment','budget','vendor','lead','document')
          AND (o.id IS NULL OR o.status='active') AND COALESCE(p.data->>'status','') NOT IN ('done','completed','cancelled','accepted','approved','rejected','paid')
          AND COALESCE(p.data->>'stage','') NOT IN ('booked','lost')
          AND COALESCE(p.data->>'dueAt',p.data->>'startAt',p.data->>'nextFollowUpAt') IS NOT NULL
          ORDER BY p."updatedAt",p.id LIMIT 5000`);
        let count=0;
        for(const row of rows){
          const when=Date.parse(row.data.dueAt??row.data.startAt??row.data.nextFollowUpAt);
          if(!Number.isFinite(when)||when>now.getTime()+86400000)continue;
          if(row.kind==='document'&&row.data.status==='draft')continue;
          const overdue=when<now.getTime();
          let recipients=[row.ownerUserId??row.createdBy];
          if(row.data.assigneeId)recipients.push(row.data.assigneeId);
          const allowed=await manager.query(`SELECT u.id FROM platform_users u WHERE u.active=true AND u.id=ANY($1::uuid[]) AND
            (u.id=$2 OR (u.role='organizer_staff' AND u."organizationId"=$3 AND EXISTS(SELECT 1 FROM tenant_members m WHERE m."userId"=u.id AND m."tenantId"=$4))
             OR ($5=true AND EXISTS(SELECT 1 FROM tenant_members m WHERE m."userId"=u.id AND m."tenantId"=$4)))`,[recipients,row.ownerUserId??row.createdBy,row.organizationId,row.tenantId,row.shared]);
          const ids=await this.notifications.enqueueUsers(manager,allowed.map((u:{id:string})=>u.id),{type:overdue?'task_overdue':'task_assigned',title:overdue?'Planning item overdue':'Planning reminder',body:`${row.data.title}${row.weddingName?' · '+row.weddingName:''} is ${overdue?'overdue':'due within 24 hours'}.`,tenantId:row.tenantId,dedupeKey:`planning:${row.id}:${row.version}:${overdue?'overdue':'due'}`});
          count+=ids.length;
        }
        return count;
      });
    }catch(error){this.logger.warn(`Planning reminders: ${String(error)}`);return 0;}finally{this.running=false;}
  }
}
