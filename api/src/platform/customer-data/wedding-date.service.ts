import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { randomUUID } from 'crypto';
import { TenantEntity } from '../entities';
import { WeddingConfigEntity } from '../../database/entities';

export function canonicalDate(value: string): string {
  if (!value) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10)!==value) {
    throw new BadRequestException('Choose a valid wedding date (YYYY-MM-DD)');
  }
  return value;
}
@Injectable()
export class WeddingDateService {
  constructor(private readonly db: DataSource) {}
  /** Both edit paths use the same lock, preserving the IDs and every related wedding record. */
  async update(tenantId: string,tenantPatch: Partial<Pick<TenantEntity,'name'|'clientEmail'|'weddingDate'>>,configPatch?: Partial<WeddingConfigEntity>) {
    return this.db.transaction(async manager => {
      const tenant=await manager.findOne(TenantEntity,{where:{id:tenantId},lock:{mode:'pessimistic_write'}});
      if(!tenant)throw new NotFoundException('Wedding not found');
      const config=await manager.findOne(WeddingConfigEntity,{where:{tenantId}});
      const requested=configPatch?.weddingDate ?? tenantPatch.weddingDate;
      const previous=config?.weddingDate || tenant.weddingDate || '';
      let next: string | undefined;
      if(requested !== undefined) {
        const value=requested===null?'':String(requested).trim();
        // Legacy display dates may be retained unchanged while editing other settings.
        if(value!==previous) next=canonicalDate(value);
      }
      Object.assign(tenant,tenantPatch);
      if(next!==undefined)tenant.weddingDate=next||null;
      await manager.save(TenantEntity,tenant);
      let saved=config;
      if(configPatch || next!==undefined) {
        const patch={...configPatch,...(next!==undefined?{weddingDate:next}:{})};
        saved=await manager.save(WeddingConfigEntity,manager.create(WeddingConfigEntity,{...(config??{brideName:'',groomName:''}),...patch,tenantId}));
      }
      if(next!==undefined && previous && previous!==next) {
        await manager.query('INSERT INTO wedding_date_alerts (id,"tenantId","weddingName","oldDate","newDate") VALUES ($1,$2,$3,$4,$5)',[randomUUID(),tenantId,tenant.name,previous,next]);
      }
      return { tenant,config:saved };
    });
  }
  async alerts() {
    const rows=await this.db.query('SELECT * FROM wedding_date_alerts ORDER BY "readAt" NULLS FIRST,"createdAt" DESC LIMIT 200');
    const [count]=await this.db.query('SELECT COUNT(*) AS unread FROM wedding_date_alerts WHERE "readAt" IS NULL');
    return {rows,unread:Number(count.unread)};
  }
  async acknowledge(id:string) {
    const rows=await this.db.query('WITH updated AS (UPDATE wedding_date_alerts SET "readAt"=COALESCE("readAt",now()) WHERE id=$1 RETURNING *) SELECT * FROM updated',[id]);
    if(!rows.length)throw new NotFoundException('Alert not found');return rows[0];
  }
}
