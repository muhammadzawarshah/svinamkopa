import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { PlatformSuperAdminGuard } from '../auth/platform-super-admin.guard';
import { UpdatePlanDto } from './plans.dto';
import { PlansService } from './plans.service';

@Controller('plans')
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  /** Public pricing page — no auth, this is the shop window. */
  @Get()
  list() {
    return this.plans.listPublic();
  }

  /** Every package including retired ones, for the super-admin's price editor. */
  @UseGuards(PlatformSuperAdminGuard)
  @Get('all')
  listAll() {
    return this.plans.listAll();
  }

  /** Rates are set here, and take effect on the pricing page immediately. */
  @UseGuards(PlatformSuperAdminGuard)
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdatePlanDto) {
    return this.plans.update(id, dto);
  }
}
