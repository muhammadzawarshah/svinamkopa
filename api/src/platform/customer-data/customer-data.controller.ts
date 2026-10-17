import { Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { PlatformAuthGuard } from '../auth/platform-auth.guard';
import { PlatformSuperAdminGuard } from '../auth/platform-super-admin.guard';
import { CurrentUser, type PlatformPrincipal } from '../auth/platform-user.decorator';
import { CustomerDataService } from './customer-data.service';
import { WeddingDateService } from './wedding-date.service';
@Controller('platform/customer-data')
export class CustomerDataController {
 constructor(private readonly data:CustomerDataService,private readonly dates:WeddingDateService) {}
 @Get('admin/alerts') @UseGuards(PlatformSuperAdminGuard)
 alerts(){return this.dates.alerts();}
 @Patch('admin/alerts/:id/read') @UseGuards(PlatformSuperAdminGuard)
 read(@Param('id',ParseUUIDPipe)id:string){return this.dates.acknowledge(id);}
 @Get('download') @Throttle({default:{limit:5,ttl:60000}})
 download(@Query('ticket')ticket:string,@Res()response:Response){return this.data.stream(ticket,response);}
 @Get(':tenantId') @UseGuards(PlatformAuthGuard)
 status(@CurrentUser()user:PlatformPrincipal,@Param('tenantId',ParseUUIDPipe)tenantId:string){return this.data.status(user,tenantId);}
 @Post(':tenantId/download-link') @UseGuards(PlatformAuthGuard) @Throttle({default:{limit:5,ttl:60000}})
 link(@CurrentUser()user:PlatformPrincipal,@Param('tenantId',ParseUUIDPipe)tenantId:string){return this.data.downloadLink(user,tenantId);}
}
