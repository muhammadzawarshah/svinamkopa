import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PlatformAuthGuard } from '../auth/platform-auth.guard';
import { PlatformSuperAdminGuard } from '../auth/platform-super-admin.guard';
import { CurrentUser, type PlatformPrincipal } from '../auth/platform-user.decorator';
import { OrganizerPackagesService } from './organizer-packages.service';
import { BuyOrganizerPackageDto, ConfirmOrganizerPurchaseDto, UpdateOrganizerPackageDto } from './organizer-packages.dto';

@Controller('organizer-packages')
export class OrganizerPackagesController {
  constructor(private readonly packages: OrganizerPackagesService) {}
  @Get() list() { return this.packages.list(); }
  @Get('all') @UseGuards(PlatformSuperAdminGuard)
  all() { return this.packages.list(true); }
  @Patch(':id') @UseGuards(PlatformSuperAdminGuard)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateOrganizerPackageDto) {
    return this.packages.update(id, dto);
  }
  @Get('purchases') @UseGuards(PlatformAuthGuard)
  purchases(@CurrentUser() user: PlatformPrincipal) { return this.packages.purchases(user); }
  @Post('checkout') @UseGuards(PlatformAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  checkout(@CurrentUser() user: PlatformPrincipal, @Body() dto: BuyOrganizerPackageDto) {
    return this.packages.checkout(user, dto.packageId);
  }
  @Post('confirm') @UseGuards(PlatformAuthGuard)
  confirm(@CurrentUser() user: PlatformPrincipal, @Body() dto: ConfirmOrganizerPurchaseDto) {
    return this.packages.confirm(user, dto.purchaseId);
  }
}
