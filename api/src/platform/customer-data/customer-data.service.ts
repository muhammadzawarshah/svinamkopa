import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import archiver from 'archiver';
import { basename } from 'path';
import { PlatformUserEntity } from '../entities';
import type { PlatformPrincipal } from '../auth/platform-user.decorator';
import { MembershipService } from '../tenancy/membership.service';
import { StorageService } from './storage.service';
import { localMedia, mediaUrls, readWeddingData, redactData } from './data-files';
import type { Response } from 'express';

@Injectable()
export class CustomerDataService {
  constructor(private readonly db:DataSource,private readonly jwt:JwtService,private readonly membership:MembershipService,private readonly storage:StorageService) {}
  async status(user:PlatformPrincipal,tenantId:string) {
    const access=await this.membership.requireAccess(user,tenantId);
    return {...await this.storage.summary(tenantId),canDownload:access.permissions===null};
  }
  async downloadLink(user:PlatformPrincipal,tenantId:string) {
    const access=await this.membership.requireAccess(user,tenantId);
    if(access.permissions!==null)throw new ForbiddenException('Full wedding access is required to download all customer data');
    const ticket=await this.jwt.signAsync({typ:'wedding-export',sub:user.id,tenantId,version:user.tokenVersion},{expiresIn:'5m'});
    return {path:'/platform/customer-data/download?ticket='+encodeURIComponent(ticket),expiresIn:300};
  }
  async authorizeTicket(ticket:string) {
    let claims:{typ:string;sub:string;tenantId:string;version:number};
    try{claims=await this.jwt.verifyAsync(ticket);}catch{throw new UnauthorizedException('Download link expired. Request a new download from your dashboard.');}
    if(claims.typ!=='wedding-export')throw new UnauthorizedException('Invalid download link');
    const user=await this.db.getRepository(PlatformUserEntity).findOne({where:{id:claims.sub}});
    if(!user?.active || user.tokenVersion!==claims.version)throw new UnauthorizedException('Sign in again to download your data');
    const principal:PlatformPrincipal={id:user.id,email:user.email,role:user.role,tenantId:user.tenantId??null,organizationId:user.organizationId??null,tokenVersion:user.tokenVersion};
    const access=await this.membership.requireAccess(principal,claims.tenantId);
    if(access.permissions!==null)throw new ForbiddenException('Full wedding access is required');
    return access.tenant;
  }
  async stream(ticket:string,response:Response) {
    const tenant=await this.authorizeTicket(ticket);
    // Downloads remain available after trial/subscription expiry; they do not modify the wedding.
    await this.storage.summary(tenant.id);
    const data=await this.db.transaction('REPEATABLE READ',manager=>readWeddingData(manager,tenant.id));
    const urls=mediaUrls(data);
    const originals=await this.db.query('SELECT key FROM tenant_storage_files WHERE "tenantId"=$1 AND "expiresAt" IS NULL',[tenant.id]);
    originals.forEach((row:{key:string})=>urls.add(row.key));
    const files: Array<{url:string;archivePath:string;path:string;size:number}>=[];
    const missing:string[]=[];
    for(const url of urls) {
      const foreign=await this.db.query('SELECT 1 FROM tenant_storage_files WHERE key=$1 AND "tenantId"<>$2 LIMIT 1',[url,tenant.id]);
      if(foreign.length){missing.push(url);continue;}
      const file=await localMedia(url).catch(()=>null);
      if(file)files.push({url,archivePath:'media/'+basename(file.path),...file});else missing.push(url);
    }
    const archive=archiver('zip',{store:true});
    response.set({'Content-Type':'application/zip','Content-Disposition':`attachment; filename="wedding-${tenant.id}.zip"`,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});
    response.on('close',()=>archive.abort());
    archive.on('error',()=>response.destroy());
    archive.on('warning',()=>response.destroy());
    archive.pipe(response);
    archive.append(JSON.stringify({version:1,exportedAt:new Date().toISOString(),wedding:{id:tenant.id,name:tenant.name,date:tenant.weddingDate},data:redactData(data),files:files.map(({path,...entry})=>entry),missingFiles:missing},null,2),{name:'wedding-data.json'});
    archive.append('Wedding Studio export\nYour wedding records are in wedding-data.json. Media files are in media/.\nThe files list maps each stored URL to its archive path. Any unavailable files are listed under missingFiles.\nDownloads do not delete or change your online wedding.\n',{name:'README.txt'});
    for(const file of files)archive.file(file.path,{name:file.archivePath});
    await archive.finalize();
  }
}
