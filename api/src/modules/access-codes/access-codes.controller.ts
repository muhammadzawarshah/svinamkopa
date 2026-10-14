import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { TenantId } from '../../platform/tenancy/tenant.decorator';
import { AccessCodesService } from './access-codes.service';
import { CreateAccessCodeDto, UpdateAccessCodeDto } from './access-codes.dto';
import { SuperAdminGuard } from './super-admin.guard';

/** Login/code management — couple (super-admin) only. */
@Controller('admin/access-codes')
@UseGuards(SuperAdminGuard)
export class AccessCodesController {
  constructor(private readonly accessCodes: AccessCodesService) {}

  @Get() list(@TenantId() tenantId: string) { return this.accessCodes.list(tenantId); }
  @Post() create(@TenantId() tenantId: string, @Body() dto: CreateAccessCodeDto) { return this.accessCodes.create(tenantId, dto); }
  @Patch(':id') update(@TenantId() tenantId: string, @Param('id') id: string, @Body() dto: UpdateAccessCodeDto) { return this.accessCodes.update(tenantId, id, dto); }
  @Delete(':id') remove(@TenantId() tenantId: string, @Param('id') id: string) { return this.accessCodes.remove(tenantId, id); }
}
