import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PlatformAuthGuard } from '../auth/platform-auth.guard';
import { PlatformSuperAdminGuard } from '../auth/platform-super-admin.guard';
import { CurrentUser, type PlatformPrincipal } from '../auth/platform-user.decorator';
import { BroadcastDto, RegisterDeviceDto, RemoveDeviceDto } from './notifications.dto';
import { NotificationsService } from './notifications.service';

@Controller('platform/notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  /** The signed-in user's inbox, newest first, with the unread count for the badge. */
  @UseGuards(PlatformAuthGuard)
  @Get()
  inbox(@CurrentUser() user: PlatformPrincipal) {
    return this.notifications.inbox(user.id);
  }

  @UseGuards(PlatformAuthGuard)
  @Post('read-all')
  readAll(@CurrentUser() user: PlatformPrincipal) {
    return this.notifications.markAllRead(user.id);
  }

  @UseGuards(PlatformAuthGuard)
  @Post('devices')
  register(@CurrentUser() user: PlatformPrincipal, @Body() dto: RegisterDeviceDto) {
    return this.notifications.registerDevice(user.id, dto.token, dto.platform);
  }

  @UseGuards(PlatformAuthGuard)
  @Post('devices/remove')
  unregister(@CurrentUser() user: PlatformPrincipal, @Body() dto: RemoveDeviceDto) {
    return this.notifications.removeDevice(user.id, dto.token);
  }

  // --- super-admin -------------------------------------------------------------

  @UseGuards(PlatformSuperAdminGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('admin/send')
  send(@CurrentUser() user: PlatformPrincipal, @Body() dto: BroadcastDto) {
    return this.notifications.broadcast(user.id, dto);
  }

  @UseGuards(PlatformSuperAdminGuard)
  @Get('admin/batches')
  async batches() {
    return { batches: await this.notifications.batches(), pushConfigured: this.notifications.pushConfigured };
  }

  @UseGuards(PlatformAuthGuard)
  @Post(':id/read')
  read(@CurrentUser() user: PlatformPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.markRead(user.id, id);
  }
}
