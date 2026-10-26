import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, UseGuards } from '@nestjs/common';
import { IsIn, IsInt, IsObject, Min } from 'class-validator';
import { PlatformAuthGuard } from '../auth/platform-auth.guard';
import { CurrentUser, type PlatformPrincipal } from '../auth/platform-user.decorator';
import { TenantId } from '../tenancy/tenant.decorator';
import { CustomizationService } from './customization.service';
class SavePageDto {
  @IsIn(['website', 'memories']) page!: 'website' | 'memories';
  @IsInt() @Min(0) expectedVersion!: number;
  @IsObject() content!: Record<string, unknown>;
}
@Controller('site/customization')
export class PublicCustomizationController {
  constructor(private readonly customization: CustomizationService) {}
  @Get() read(@TenantId() tenantId: string) { return this.customization.read(tenantId); }
}
@Controller('platform/weddings/:tenantId/customization')
@UseGuards(PlatformAuthGuard)
export class CustomizationController {
  constructor(private readonly customization: CustomizationService) {}
  @Get() editor(@CurrentUser() user: PlatformPrincipal, @Param('tenantId', ParseUUIDPipe) id: string) { return this.customization.editor(user, id); }
  @Patch() save(@CurrentUser() user: PlatformPrincipal, @Param('tenantId', ParseUUIDPipe) id: string, @Body() dto: SavePageDto) { return this.customization.save(user, id, dto.page, dto.expectedVersion, dto.content); }
}
