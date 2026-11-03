import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PlatformAuthGuard } from '../auth/platform-auth.guard';
import { CurrentUser, type PlatformPrincipal } from '../auth/platform-user.decorator';
import { CreateMeetingDto } from './meetings.dto';
import { MeetingsService } from './meetings.service';
@Controller('platform/meetings')
@UseGuards(PlatformAuthGuard)
export class MeetingsController {
  constructor(private readonly meetings: MeetingsService) {}
  @Get() list(@CurrentUser() user: PlatformPrincipal) { return this.meetings.list(user); }
  @Post() @Throttle({default:{limit:20,ttl:60000}})
  create(@CurrentUser() user: PlatformPrincipal,@Body() input: CreateMeetingDto) { return this.meetings.create(user,input); }
  @Post(':id/cancel') cancel(@CurrentUser() user: PlatformPrincipal,@Param('id',ParseUUIDPipe) id: string) { return this.meetings.cancel(user,id); }
}
