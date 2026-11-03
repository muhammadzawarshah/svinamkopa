import { Controller, Get, Header, Param, Query, UseGuards, NotFoundException } from '@nestjs/common';
import { PlatformSuperAdminGuard } from '../auth/platform-super-admin.guard';
import { BusinessDashboardService } from './business-dashboard.service';
import type { DashboardKind } from './business-dashboard.model';
@Controller('platform/admin/dashboards')
@UseGuards(PlatformSuperAdminGuard)
export class BusinessDashboardController {
  constructor(private readonly dashboards: BusinessDashboardService) {}
  @Get(':kind')
  @Header('Cache-Control', 'no-store')
  report(@Param('kind') kind: string, @Query('from') from?: string, @Query('to') to?: string, @Query('currency') currency?: string) {
    if (!['sales', 'marketing', 'finance'].includes(kind)) throw new NotFoundException('Dashboard not found');
    return this.dashboards.report(kind as DashboardKind, from, to, currency);
  }
}
