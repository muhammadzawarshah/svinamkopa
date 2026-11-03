import { parseGuestCsv } from './guest-csv';
import { NotificationsService } from '../notifications/notifications.service';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { mkdir, readFile, unlink, writeFile } from 'fs/promises';
import { join, resolve } from 'path';
import { DataSource, EntityManager } from 'typeorm';
import type { PlatformPrincipal } from '../auth/platform-user.decorator';
import { PlatformRole, TenantStatus } from '../platform.enums';
import { OrganizationEntity, PlatformUserEntity, TenantEntity, TenantMemberEntity } from '../entities';
import { MembershipService } from '../tenancy/membership.service';
import { validatePlanningData, type PlanningKind } from './planning.fields';
import { SavePlanningDto, RespondPlanningDto, FilePlanningDto } from './planning.dto';

export type PlanningRecord = {
  id: string; organizationId: string | null; tenantId: string | null; kind: PlanningKind;
  data: Record<string, any>; shared: boolean; version: number; createdBy: string; updatedBy: string;
  createdAt: Date; updatedAt: Date; deletedAt?: Date | null;
};
const TEMPLATE = [
  ['vision','Agree wedding priorities and budget',-270,'Planning'],
  ['venue','Book the venue',-240,'Venue'],
  ['photography','Confirm photographer and videographer',-180,'Vendors'],
  ['catering','Choose caterer and menu',-150,'Vendors'],
  ['guest-list','Prepare guest list and send invitations',-120,'Guests'],
  ['design','Approve flowers, decor and layout',-90,'Design'],
  ['rsvp','Follow up on outstanding RSVPs',-30,'Guests'],
  ['seating','Confirm seating and dietary requirements',-21,'Guests'],
  ['vendors','Confirm vendor arrival times and balances',-14,'Vendors'],
  ['run-sheet','Share the final wedding-day timeline',-7,'Timeline'],
  ['rehearsal','Confirm rehearsal and team responsibilities',-2,'Timeline'],
  ['close','Reconcile final invoices and collect feedback',7,'After wedding'],
] as const;

@Injectable()
export class PlanningService {
  constructor(private readonly db: DataSource, private readonly membership: MembershipService, private readonly notifications: NotificationsService) {}

  private async organization(user: PlatformPrincipal) {
    if (!user.organizationId || ![PlatformRole.OrganizerOwner,PlatformRole.OrganizerStaff].includes(user.role)) throw new ForbiddenException('An organiser account is required');
    const org = await this.db.getRepository(OrganizationEntity).findOneBy({id:user.organizationId});
    if (!org || org.status !== TenantStatus.Active) throw new ForbiddenException('This organiser account is not active');
    return org;
  }
  private async scope(user: PlatformPrincipal, tenantId?: string, edit = false) {
    if (!tenantId) {
      const org = await this.organization(user);
      if (edit && user.role !== PlatformRole.OrganizerOwner) throw new ForbiddenException('Only the organiser owner can manage enquiries');
      return { organizationId: org.id, canEdit: user.role === PlatformRole.OrganizerOwner };
    }
    const access = await this.membership.requireAccess(user, tenantId);
    const canEdit = access.canManageBilling || (user.role === PlatformRole.OrganizerStaff && access.permissions === null);
    if (edit && !canEdit) throw new ForbiddenException('You have read-only planning access');
    return { organizationId: access.tenant.organizationId ?? null, canEdit };
  }
  private visible(user: PlatformPrincipal, row: PlanningRecord) {
    if (user.role === PlatformRole.Client) return row.shared && (!row.data.assigneeId || row.data.assigneeId === user.id);
    if (row.kind === 'document' && user.role === PlatformRole.OrganizerStaff) return false;
    if (row.kind === 'lead' && user.role === PlatformRole.OrganizerStaff) return row.data.assigneeId === user.id;
    return true;
  }
  private clean(row: PlanningRecord) {
    const {storageKey, ...data} = row.data;
    return {...row,data};
  }
  async get(user: PlatformPrincipal, id: string, edit = false): Promise<PlanningRecord> {
    const [row] = await this.db.query('SELECT * FROM wedding_planning_records WHERE id=$1 AND "deletedAt" IS NULL',[id]);
    if (!row) throw new NotFoundException('Planning item not found');
    if (!row.tenantId && row.organizationId !== user.organizationId) throw new NotFoundException('Planning item not found');
    await this.scope(user,row.tenantId ?? undefined,edit);
    if (!this.visible(user,row)) throw new NotFoundException('Planning item not found');
    return row;
  }
  async list(user: PlatformPrincipal, tenantId?: string) {
    const scope = tenantId ? await this.scope(user,tenantId) : null;
    let rows: PlanningRecord[], weddings: Array<{id:string;name:string;weddingDate:string|null}>;
    if (tenantId) {
      rows = await this.db.query('SELECT * FROM wedding_planning_records WHERE "tenantId"=$1 AND "deletedAt" IS NULL ORDER BY "createdAt",id LIMIT 2001',[tenantId]);
      weddings = await this.db.query('SELECT id,name,"weddingDate" FROM tenants WHERE id=$1',[tenantId]);
    } else {
      if (user.organizationId) await this.organization(user);
      rows = await this.db.query(`SELECT p.* FROM wedding_planning_records p WHERE p."deletedAt" IS NULL AND (
        ($1='organizer_owner' AND p."organizationId"=$2) OR
        (p."tenantId"=$3) OR
        (p."tenantId" IN (SELECT "tenantId" FROM tenant_members WHERE "userId"=$4)) OR
        ($1='organizer_staff' AND p."organizationId"=$2 AND p.kind='lead' AND p.data->>'assigneeId'=$4::text))
        ORDER BY p."createdAt",p.id LIMIT 2001`,[user.role,user.organizationId,user.tenantId,user.id]);
      weddings = await this.db.query(`SELECT id,name,"weddingDate" FROM tenants WHERE
        ($1='organizer_owner' AND "organizationId"=$2) OR id=$3 OR
        id IN (SELECT "tenantId" FROM tenant_members WHERE "userId"=$4) ORDER BY "weddingDate" NULLS LAST`,[user.role,user.organizationId,user.tenantId,user.id]);
    }
    const accessChecks = await Promise.all(weddings.map(async wedding => {
      try { await this.membership.requireAccess(user,wedding.id); return wedding; } catch { return null; }
    }));
    weddings = accessChecks.filter((w): w is NonNullable<typeof w> => w !== null);
    const allowed = new Set(weddings.map(w=>w.id));
    rows = rows.filter(row=>row.tenantId ? allowed.has(row.tenantId) : row.organizationId === user.organizationId);
    const truncated = rows.length > 2000;
    rows = rows.slice(0,2000).filter(row=>this.visible(user,row));
    const ids = weddings.map(w=>w.id);
    let legacyTasks: any[] = [];
    if (ids.length && [PlatformRole.OrganizerOwner,PlatformRole.OrganizerStaff].includes(user.role)) {
      legacyTasks = await this.db.query(`SELECT id,title,"tenantId","assigneeId","dueAt","completedAt",'team' AS source,"createdAt","weddingName"
        FROM team_tasks WHERE "tenantId"=ANY($1::uuid[]) AND ($2='organizer_owner' OR "assigneeId"=$3)
        UNION ALL SELECT t.id,t.title,t."tenantId",NULL,t."dueAt",t."completedAt",'group' AS source,t."createdAt",t."weddingName"
        FROM team_chat_group_tasks t WHERE t."tenantId"=ANY($1::uuid[]) AND ($2='organizer_owner' OR
          EXISTS (SELECT 1 FROM team_chat_group_members m WHERE m."groupId"=t."groupId" AND m."userId"=$3))`,[ids,user.role,user.id]);
    }
    const people = tenantId
      ? await this.db.query(`SELECT u.id,u."fullName",u.role FROM platform_users u WHERE u.active=true AND
          (u.id=$1 OR u.id IN (SELECT "userId" FROM tenant_members WHERE "tenantId"=$2)) ORDER BY u."fullName"`,[user.id,tenantId])
      : user.organizationId && user.role === PlatformRole.OrganizerOwner
        ? await this.db.query('SELECT id,"fullName",role FROM platform_users WHERE "organizationId"=$1 AND active=true',[user.organizationId]) : [];
    const responses = rows.length ? await this.db.query(`SELECT r.* FROM wedding_planning_responses r
      JOIN wedding_planning_records p ON p.id=r."recordId" AND p.version=r."recordVersion"
      WHERE r."recordId"=ANY($1::uuid[]) ORDER BY r."createdAt"`,[rows.map(r=>r.id)]) : [];
    return { records:rows.map(r=>this.clean(r)), weddings, people, responses, legacyTasks, truncated,
      canEdit: scope?.canEdit ?? (user.role === PlatformRole.OrganizerOwner || user.role === PlatformRole.Owner),
      canManageLeads:user.role === PlatformRole.OrganizerOwner };
  }
  private async audit(manager: EntityManager,user: PlatformPrincipal,row: PlanningRecord,action: string) {
    await manager.query(`INSERT INTO wedding_planning_activity (id,"recordId","tenantId","organizationId","userId",action,version,snapshot)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,[randomUUID(),row.id,row.tenantId,row.organizationId,user.id,action,row.version,row.data]);
  }
  private async notify(manager: EntityManager,user: PlatformPrincipal,row: PlanningRecord,responded=false) {
    let ids: string[] = [];
    if (responded && row.organizationId) {
      const org=await manager.findOneBy(OrganizationEntity,{id:row.organizationId});
      if(org)ids.push(org.ownerUserId);
    } else {
      if(row.data.assigneeId)ids.push(row.data.assigneeId);
      if(row.shared&&row.tenantId){
        const members=await manager.query(`SELECT m."userId" FROM tenant_members m JOIN platform_users u ON u.id=m."userId"
          WHERE m."tenantId"=$1 AND m.role IN ('client_owner','client_member') AND u.active=true`,[row.tenantId]);
        ids.push(...members.map((m:{userId:string})=>m.userId));
      }
    }
    ids=ids.filter(id=>id!==user.id&&(!row.data.assigneeId||responded||id===row.data.assigneeId));
    await this.notifications.enqueueUsers(manager,ids,{type:responded?'task_completed':'task_assigned',title:responded?'Couple planning response':'Planning update',body:`${row.data.title} ${responded?'has a new couple response.':'has been shared or assigned to you.'}`,tenantId:row.tenantId,dedupeKey:`planning-update:${row.id}:${row.version}:${responded?'response':'save'}`});
  }
  private async references(manager: EntityManager,user: PlatformPrincipal,tenantId: string | undefined,data: Record<string,unknown>) {
    if (data.assigneeId) {
      const assignee = await manager.findOne(PlatformUserEntity,{where:{id:String(data.assigneeId),active:true}});
      if (!assignee) throw new BadRequestException('Assignee not found');
      if (tenantId) {
        const tenant = await manager.findOneByOrFail(TenantEntity,{id:tenantId});
        const org = tenant.organizationId ? await manager.findOneBy(OrganizationEntity,{id:tenant.organizationId}) : null;
        const member = await manager.findOneBy(TenantMemberEntity,{tenantId,userId:assignee.id});
        if (assignee.id !== user.id && org?.ownerUserId !== assignee.id && assignee.tenantId !== tenantId && !member) throw new BadRequestException('Assign this wedding to the person before assigning its planning work');
      } else if (assignee.organizationId !== user.organizationId) throw new BadRequestException('Assignee must belong to your organisation');
    }
    if (data.vendorId) {
      const rows = await manager.query(`SELECT id FROM wedding_planning_records WHERE id=$1 AND "tenantId"=$2 AND kind='vendor' AND "deletedAt" IS NULL`,[data.vendorId,tenantId]);
      if (!rows.length) throw new BadRequestException('Choose a vendor from this wedding');
    }
  }
  async save(user: PlatformPrincipal,dto: SavePlanningDto,id?: string) {
    const scope = await this.scope(user,dto.tenantId,true);
    if (dto.kind !== 'lead' && !dto.tenantId) throw new BadRequestException('Choose a wedding');
    if (dto.kind === 'lead' && dto.tenantId) throw new BadRequestException('Enquiries belong to the organiser business');
    if (dto.kind === 'file') throw new BadRequestException('Use the file upload form');
    const data = validatePlanningData(dto.kind,dto.data);
    if (dto.kind === 'document' && data.status === 'accepted') throw new BadRequestException('Acceptance must be recorded by the client');
    if (dto.kind === 'document' && data.status === 'paid' && (data.documentType !== 'invoice' || !data.paidAt || !data.paymentMethod || !data.paymentReference)) throw new BadRequestException('A paid invoice needs a payment date, method and reference');
    if (dto.kind === 'document' && user.role === PlatformRole.OrganizerStaff) throw new ForbiddenException('Only the business owner can manage commercial documents');
    return this.db.transaction(async manager=>{
      let previous: PlanningRecord | undefined;
      if (id) {
        previous = await this.get(user,id,true);
        if (previous.kind !== dto.kind || previous.tenantId !== (dto.tenantId ?? null)) throw new BadRequestException('Item type and wedding cannot be changed');
        if (!dto.version) throw new BadRequestException('Reload this item before editing');
      }
      await this.references(manager,user,dto.tenantId,data);
      const rows = id ? await manager.query(`WITH updated AS (UPDATE wedding_planning_records SET data=$1,shared=$2,version=version+1,"updatedBy"=$3,"updatedAt"=now()
        WHERE id=$4 AND version=$5 AND "deletedAt" IS NULL RETURNING *) SELECT * FROM updated`,[data,dto.shared??false,user.id,id,dto.version])
        : await manager.query(`INSERT INTO wedding_planning_records (id,"organizationId","tenantId",kind,data,shared,"createdBy","updatedBy")
          VALUES ($1,$2,$3,$4,$5,$6,$7,$7) RETURNING *`,[randomUUID(),scope.organizationId,dto.tenantId??null,dto.kind,data,dto.shared??false,user.id]);
      if (!rows.length) throw new ConflictException('This item changed. Reload before saving.');
      await this.audit(manager,user,rows[0],id?'updated':'created');
      await this.notify(manager,user,rows[0]);
      return this.clean(rows[0]);
    });
  }
  async remove(user: PlatformPrincipal,id: string,version: number) {
    const item = await this.get(user,id,true);
    if (item.kind === 'document' && user.role === PlatformRole.OrganizerStaff) throw new ForbiddenException('Only the owner can manage commercial documents');
    if (item.kind === 'vendor') {
      const dependencies = await this.db.query(`SELECT id FROM wedding_planning_records WHERE data->>'vendorId'=$1 AND "deletedAt" IS NULL LIMIT 1`,[id]);
      if (dependencies.length) throw new BadRequestException('Remove this vendor from linked budget or timeline items before deleting it');
    }
    return this.db.transaction(async manager=>{
      const rows = await manager.query('WITH updated AS (UPDATE wedding_planning_records SET "deletedAt"=now(),version=version+1,"updatedBy"=$1 WHERE id=$2 AND version=$3 AND "deletedAt" IS NULL RETURNING *) SELECT * FROM updated',[user.id,id,version]);
      if (!rows.length) throw new ConflictException('This item changed. Reload before deleting.');
      await this.audit(manager,user,rows[0],'deleted');
      return {deleted:true};
    });
  }
  async respond(user: PlatformPrincipal,id: string,dto: RespondPlanningDto) {
    const item = await this.get(user,id);
    if (!item.tenantId || !item.shared || (item.data.assigneeId && item.data.assigneeId !== user.id)) throw new ForbiddenException('This item is not assigned or shared with you');
    const member = await this.db.getRepository(TenantMemberEntity).findOneBy({tenantId:item.tenantId,userId:user.id});
    if (user.role !== PlatformRole.Client || !member) throw new ForbiddenException('Only a linked couple account can record this response');
    let status: string;
    if (item.kind === 'task' && dto.action === 'complete') status='done';
    else if (item.kind === 'decision' && ['approve','reject'].includes(dto.action)) status=dto.action==='approve'?'approved':'rejected';
    else if (item.kind === 'document' && dto.action === 'accept' && item.data.documentType !== 'invoice' && item.data.status === 'sent' && dto.name?.trim()) status='accepted';
    else throw new BadRequestException('This response is not available for this item');
    return this.db.transaction(async manager=>{
      const rows = await manager.query(`WITH updated AS (UPDATE wedding_planning_records SET data=jsonb_set(data,'{status}',to_jsonb($1::text)),"updatedAt"=now(),"updatedBy"=$2
        WHERE id=$3 AND version=$4 AND "deletedAt" IS NULL AND COALESCE(data->>'status','') NOT IN ('done','approved','rejected','accepted') RETURNING *) SELECT * FROM updated`,[status,user.id,id,dto.version]);
      if (!rows.length) throw new ConflictException('This item changed or was already answered. Reload before responding.');
      await manager.query(`INSERT INTO wedding_planning_responses (id,"recordId","recordVersion","userId",action,name,comment,"contentHash")
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,[randomUUID(),id,dto.version,user.id,dto.action,dto.name?.trim()??null,dto.comment??null,createHash('sha256').update(JSON.stringify(item.data)).digest('hex')]);
      await this.audit(manager,user,rows[0],'responded');
      await this.notify(manager,user,rows[0],true);
      return this.clean(rows[0]);
    });
  }
  async seedChecklist(user: PlatformPrincipal,tenantId: string) {
    await this.scope(user,tenantId,true);
    const tenant = await this.db.getRepository(TenantEntity).findOneByOrFail({id:tenantId});
    if (!tenant.weddingDate) throw new BadRequestException('Set the wedding date before applying a dated checklist');
    return this.db.transaction(async manager=>{
      // Serialise template application; retries cannot create duplicate tasks.
      await manager.query('SELECT id FROM tenants WHERE id=$1 FOR UPDATE',[tenantId]);
      let created=0;
      for (const [key,title,offset,category] of TEMPLATE) {
        const due=new Date(tenant.weddingDate+'T09:00:00Z');due.setUTCDate(due.getUTCDate()+offset);
        const data={title,status:'todo',priority:'normal',dueAt:due.toISOString(),category,templateKey:key};
        const rows=await manager.query(`INSERT INTO wedding_planning_records (id,"organizationId","tenantId",kind,data,"createdBy","updatedBy")
          VALUES ($1,$2,$3,'task',$4,$5,$5) ON CONFLICT DO NOTHING RETURNING *`,[randomUUID(),tenant.organizationId,tenantId,data,user.id]);
        if(rows.length){created++;await this.audit(manager,user,rows[0],'created');}
      }
      return {created};
    });
  }
  async importGuests(user: PlatformPrincipal,tenantId: string,csv: string) {
    const scope=await this.scope(user,tenantId,true);
    const records=parseGuestCsv(csv);
    return this.db.transaction(async manager=>{
      for(const data of records){
        const [row]=await manager.query(`INSERT INTO wedding_planning_records (id,"organizationId","tenantId",kind,data,"createdBy","updatedBy")
          VALUES ($1,$2,$3,'guest',$4,$5,$5) RETURNING *`,[randomUUID(),scope.organizationId,tenantId,data,user.id]);
        await this.audit(manager,user,row,'imported');
      }
      return {created:records.length};
    });
  }
  async upload(user: PlatformPrincipal,dto: FilePlanningDto,file?: Express.Multer.File) {
    const scope=await this.scope(user,dto.tenantId,true);
    if(!file?.buffer.length)throw new BadRequestException('Choose a file');
    if(file.buffer.length>10*1024*1024)throw new BadRequestException('Files must be no larger than 10 MB');
    const b=file.buffer;
    const mime=b.subarray(0,5).toString()==='%PDF-'?'application/pdf':b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':b[0]===255&&b[1]===216&&b[2]===255?'image/jpeg':null;
    if(!mime)throw new BadRequestException('Upload a PDF, PNG or JPEG file');
    const id=randomUUID(),key=randomUUID();const directory=resolve('private','planning');await mkdir(directory,{recursive:true});
    await writeFile(join(directory,key),b,{flag:'wx',mode:0o600});
    try {
      return await this.db.transaction(async manager=>{
        const [row]=await manager.query(`INSERT INTO wedding_planning_records (id,"organizationId","tenantId",kind,data,shared,"createdBy","updatedBy")
          VALUES ($1,$2,$3,'file',$4,$5,$6,$6) RETURNING *`,[id,scope.organizationId,dto.tenantId,{title:dto.title,description:dto.description??'',storageKey:key,mime,size:b.length,originalName:file.originalname.replace(/[^a-zA-Z0-9._ -]/g,'_').slice(0,160)},dto.shared==='true',user.id]);
        await this.audit(manager,user,row,'uploaded');await this.notify(manager,user,row);return this.clean(row);
      });
    }catch(error){await unlink(join(directory,key)).catch(()=>{});throw error;}
  }
  async download(user: PlatformPrincipal,id: string) {
    const row=await this.get(user,id);
    if(row.kind!=='file'||!row.data.storageKey)throw new NotFoundException('File not found');
    return {buffer:await readFile(join(resolve('private','planning'),row.data.storageKey)),mime:row.data.mime,name:row.data.originalName};
  }
}
