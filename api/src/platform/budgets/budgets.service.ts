import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { isUUID } from 'class-validator';
import { DataSource, type EntityManager } from 'typeorm';
import type { PlatformPrincipal } from '../auth/platform-user.decorator';
import type { AddWeddingPaymentDto, SaveBudgetDto } from './budgets.dto';
const LIMIT=100000000000;
const amount=(value:unknown,min=0)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=min&&value<=LIMIT;
export function budgetTotals(total:number|null,paid:number){return {total,paid,remaining:total===null?0:Math.max(0,total-paid),overpaid:total===null?0:Math.max(0,paid-total)};}
@Injectable()
export class BudgetsService {
 constructor(private readonly db:DataSource){}
 private async organization(user:PlatformPrincipal){
  if(user.role!=='organizer_owner'||!user.organizationId)throw new ForbiddenException('Only organiser owners can manage wedding budgets.');
  const [org]=await this.db.query(`SELECT id FROM organizations WHERE id=$1 AND "ownerUserId"=$2 AND status='active'`,[user.organizationId,user.id]);
  if(!org)throw new ForbiddenException('Your organiser account is unavailable.');
  return org.id as string;
 }
 private async wedding(m:EntityManager,org:string,id:string){
  const [row]=await m.query('SELECT id FROM tenants WHERE id=$1 AND "organizationId"=$2 FOR UPDATE',[id,org]);
  if(!row)throw new NotFoundException('Wedding not found.');
 }
 async list(user:PlatformPrincipal){
  const org=await this.organization(user);
  const rows=await this.db.query(`SELECT t.id,t.name,t."weddingDate",t.status,b.total,b.version,
    COALESCE(p.paid,0) AS paid FROM tenants t
    LEFT JOIN organizer_wedding_budgets b ON b."tenantId"=t.id AND b."organizationId"=$1
    LEFT JOIN (SELECT "tenantId",SUM(CASE WHEN kind='payment' THEN amount ELSE -amount END) AS paid
      FROM organizer_wedding_payments WHERE "organizationId"=$1 AND "voidedAt" IS NULL GROUP BY "tenantId") p ON p."tenantId"=t.id
    WHERE t."organizationId"=$1 ORDER BY t."weddingDate" NULLS LAST,t.name`,[org]);
  const weddings=rows.map((r:any)=>({...r,...budgetTotals(r.total===null?null:Number(r.total),Number(r.paid)),version:r.version??0,currency:'EUR'}));
  const summary=weddings.reduce((s:any,r:any)=>({total:s.total+(r.total??0),paid:s.paid+r.paid,remaining:s.remaining+r.remaining,overpaid:s.overpaid+r.overpaid}),{total:0,paid:0,remaining:0,overpaid:0});
  return {weddings,summary,currency:'EUR'};
 }
 async payments(user:PlatformPrincipal,id:string){
  const org=await this.organization(user);
  const [wedding]=await this.db.query('SELECT id FROM tenants WHERE id=$1 AND "organizationId"=$2',[id,org]);
  if(!wedding)throw new NotFoundException('Wedding not found.');
  const rows=await this.db.query(`SELECT id,amount,kind,"paidOn"::text AS "paidOn",method,note,"createdAt","voidedAt" FROM organizer_wedding_payments WHERE "tenantId"=$1 AND "organizationId"=$2 ORDER BY "paidOn" DESC,"createdAt" DESC`,[id,org]);
  return rows.map((r:any)=>({...r,amount:Number(r.amount)}));
 }
 async save(user:PlatformPrincipal,id:string,input:SaveBudgetDto){
  const org=await this.organization(user);
  if(!amount(input.total)||!Number.isSafeInteger(input.version)||input.version<0)throw new BadRequestException('Enter a valid budget amount.');
  return this.db.transaction(async m=>{
   await this.wedding(m,org,id);
   const [before]=await m.query('SELECT version FROM organizer_wedding_budgets WHERE "tenantId"=$1',[id]);
   if((before?.version??0)!==input.version)throw new ConflictException('This budget changed. Refresh and try again.');
   const [row]=await m.query(`INSERT INTO organizer_wedding_budgets ("tenantId","organizationId",total,"updatedBy") VALUES($1,$2,$3,$4)
    ON CONFLICT ("tenantId") DO UPDATE SET total=EXCLUDED.total,version=organizer_wedding_budgets.version+1,"updatedBy"=EXCLUDED."updatedBy","updatedAt"=now() RETURNING total,version`,[id,org,input.total,user.id]);
   return {...row,total:Number(row.total)};
  });
 }
 async add(user:PlatformPrincipal,id:string,input:AddWeddingPaymentDto){
  const org=await this.organization(user);
  if(!amount(input.amount,1)||!isUUID(input.requestId)||!['payment','refund'].includes(input.kind)||!['bank','cash','card','other'].includes(input.method)||typeof input.note!=='string'||input.note.length>240||!/^\d{4}-\d{2}-\d{2}$/.test(input.paidOn)||!Number.isFinite(Date.parse(input.paidOn))||new Date(input.paidOn).toISOString().slice(0,10)!==input.paidOn)throw new BadRequestException('Enter valid payment details.');
  // Received payments must describe money already received, including any advance payment.
  if(input.paidOn>new Date().toISOString().slice(0,10))throw new BadRequestException('Payment date cannot be in the future.');
  return this.db.transaction(async m=>{
   await this.wedding(m,org,id);
   const [existing]=await m.query('SELECT *,"paidOn"::text AS "paidOn" FROM organizer_wedding_payments WHERE "organizationId"=$1 AND "requestId"=$2',[org,input.requestId]);
   if(existing){
    if(existing.tenantId!==id||Number(existing.amount)!==input.amount||existing.kind!==input.kind||String(existing.paidOn).slice(0,10)!==input.paidOn||existing.method!==input.method||existing.note!==input.note.trim())throw new ConflictException('This payment reference has already been used.');
    return {id:existing.id};
   }
   const [budget]=await m.query('SELECT total FROM organizer_wedding_budgets WHERE "tenantId"=$1',[id]);
   if(!budget)throw new BadRequestException('Set the wedding budget before recording payments.');
   const [sum]=await m.query(`SELECT COALESCE(SUM(CASE WHEN kind='payment' THEN amount ELSE -amount END),0) AS paid FROM organizer_wedding_payments WHERE "tenantId"=$1 AND "voidedAt" IS NULL`,[id]);
   const next=Number(sum.paid)+(input.kind==='payment'?input.amount:-input.amount);
   if(next<0)throw new BadRequestException('Refund cannot exceed received payments.');
   if(next>LIMIT)throw new BadRequestException('Wedding payment limit exceeded.');
   const paymentId=randomUUID();
   await m.query(`INSERT INTO organizer_wedding_payments (id,"tenantId","organizationId","requestId",amount,kind,"paidOn",method,note,"createdBy") VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,[paymentId,id,org,input.requestId,input.amount,input.kind,input.paidOn,input.method,input.note.trim(),user.id]);
   return {id:paymentId};
  });
 }
 async voidPayment(user:PlatformPrincipal,id:string,paymentId:string){
  const org=await this.organization(user);
  return this.db.transaction(async m=>{
   await this.wedding(m,org,id);
   const [row]=await m.query('SELECT * FROM organizer_wedding_payments WHERE id=$1 AND "tenantId"=$2 AND "organizationId"=$3',[paymentId,id,org]);
   if(!row)throw new NotFoundException('Payment not found.');
   if(row.voidedAt)return {voided:true};
   const [sum]=await m.query(`SELECT COALESCE(SUM(CASE WHEN kind='payment' THEN amount ELSE -amount END),0) AS paid FROM organizer_wedding_payments WHERE "tenantId"=$1 AND "voidedAt" IS NULL AND id<>$2`,[id,paymentId]);
   if(Number(sum.paid)<0)throw new ConflictException('Cancel related refunds before cancelling this payment.');
   await m.query('UPDATE organizer_wedding_payments SET "voidedAt"=now(),"voidedBy"=$2 WHERE id=$1',[paymentId,user.id]);
   return {voided:true};
  });
 }
}
