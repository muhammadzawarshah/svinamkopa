import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { unlink } from 'fs/promises';
import { SubscriptionsService } from '../billing/subscriptions.service';
import { AlertsService } from '../notifications/alerts.service';
import { localMedia, mediaUrls, readWeddingData } from './data-files';

@Injectable()
export class StorageService {
  constructor(private readonly db: DataSource, private readonly subscriptions: SubscriptionsService, private readonly alerts: AlertsService) {}

  /** Storage warnings go out as uploads happen, not just on the hourly sweep. Never fails the upload. */
  private warnIfFilling(tenantId: string) { void this.alerts.checkStorage(tenantId).catch(() => undefined); }

  /** Backfill old files once, including site images and voice recordings. Existing data is never deleted to fit a new limit. */
  private async initialize(tenantId: string) {
    if ((await this.db.query('SELECT 1 FROM tenant_storage_initialized WHERE "tenantId"=$1',[tenantId])).length) return;
    await this.db.transaction(async manager => {
      await manager.query('SELECT id FROM tenants WHERE id=$1 FOR UPDATE',[tenantId]);
      if ((await manager.query('SELECT 1 FROM tenant_storage_initialized WHERE "tenantId"=$1',[tenantId])).length) return;
      const data = await readWeddingData(manager,tenantId);
      for (const url of mediaUrls(data)) {
        const file = await localMedia(url).catch(() => null);
        if (file) await manager.query('INSERT INTO tenant_storage_files ("tenantId",key,bytes) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',[tenantId,url,file.size]);
      }
      await manager.query('INSERT INTO tenant_storage_initialized ("tenantId") VALUES ($1) ON CONFLICT DO NOTHING',[tenantId]);
    });
  }
  async summary(tenantId: string) {
    await this.initialize(tenantId);
    const entitlement = await this.subscriptions.entitlement(tenantId);
    const [row] = await this.db.query(`SELECT COALESCE(SUM(bytes) FILTER (WHERE "expiresAt" IS NULL),0) AS used,
      COALESCE(SUM(bytes) FILTER (WHERE "expiresAt">now()),0) AS reserved FROM tenant_storage_files WHERE "tenantId"=$1`,[tenantId]);
    const usedBytes=Number(row.used), reservedBytes=Number(row.reserved), limitBytes=entitlement.storageLimitBytes;
    return { usedBytes, reservedBytes, limitBytes, configured: limitBytes !== null,
      remainingBytes: limitBytes === null ? null : Math.max(0,limitBytes-usedBytes-reservedBytes), eventLimit: null, trialDays: entitlement.trialDays };
  }
  async reserve(tenantId: string,key: string,bytes: number,temporary=false) {
    if (!Number.isSafeInteger(bytes) || bytes < 0) throw new BadRequestException('Invalid file size');
    await this.initialize(tenantId);
    const { storageLimitBytes: limit } = await this.subscriptions.entitlement(tenantId);
    await this.db.transaction(async manager => {
      // Serializes quota checks across requests and API processes.
      await manager.query('SELECT id FROM tenants WHERE id=$1 FOR UPDATE',[tenantId]);
      const foreign = await manager.query('SELECT 1 FROM tenant_storage_files WHERE key=$1 AND "tenantId"<>$2 LIMIT 1',[key,tenantId]);
      if (foreign.length) throw new ForbiddenException('This media belongs to another wedding');
      const [row] = await manager.query(`SELECT COALESCE(SUM(bytes),0) AS used FROM tenant_storage_files
        WHERE "tenantId"=$1 AND key<>$2 AND ("expiresAt" IS NULL OR "expiresAt">now())`,[tenantId,key]);
      if (limit !== null && Number(row.used)+bytes>limit) throw new ForbiddenException('Wedding storage is full. Ask the account owner to increase the storage allowance.');
      await manager.query(`INSERT INTO tenant_storage_files ("tenantId",key,bytes,"expiresAt") VALUES ($1,$2,$3,$4)
        ON CONFLICT ("tenantId",key) DO UPDATE SET bytes=EXCLUDED.bytes,"expiresAt"=EXCLUDED."expiresAt"`,[tenantId,key,bytes,temporary?new Date(Date.now()+86400000):null]);
    });
    this.warnIfFilling(tenantId);
  }
  async registerFile(tenantId: string,file: Express.Multer.File) {
    if (!file) throw new BadRequestException('Choose a file to upload');
    const url='/uploads/'+file.filename;
    try { const actual=await localMedia(url); await this.reserve(tenantId,url,actual.size); }
    catch(error) { await unlink(file.path).catch(()=>undefined); throw error; }
  }
  async complete(tenantId: string,key: string,url: string,size: number) {
    await this.db.transaction(async manager => {
      await manager.query('SELECT id FROM tenants WHERE id=$1 FOR UPDATE',[tenantId]);
      const [row]=await manager.query('SELECT bytes FROM tenant_storage_files WHERE "tenantId"=$1 AND key=$2 AND "expiresAt">now()',[tenantId,key]);
      if(!row && (await manager.query('SELECT 1 FROM tenant_storage_files WHERE \"tenantId\"=$1 AND key=$2 AND bytes=$3',[tenantId,url,size])).length)return;
      if (!row || Number(row.bytes)!==size) throw new BadRequestException('Upload reservation expired. Start the upload again.');
      await manager.query('INSERT INTO tenant_storage_files ("tenantId",key,bytes) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',[tenantId,url,size]);
      await manager.query('DELETE FROM tenant_storage_files WHERE "tenantId"=$1 AND key=$2',[tenantId,key]);
    });
    this.warnIfFilling(tenantId);
  }
  async assertReferences(tenantId: string,value: unknown) {
    await this.initialize(tenantId);
    for (const url of mediaUrls(value)) {
      const owned=await this.db.query('SELECT bytes FROM tenant_storage_files WHERE "tenantId"=$1 AND key=$2 AND "expiresAt" IS NULL',[tenantId,url]);
      if (!owned.length) throw new BadRequestException('Upload this media to the current wedding before using it');
    }
  }
}
