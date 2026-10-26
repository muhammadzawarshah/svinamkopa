import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PlatformAuthGuard } from '../auth/platform-auth.guard';
import { CurrentUser, type PlatformPrincipal } from '../auth/platform-user.decorator';
import { ReadTeamMessagesDto, SendTeamMessageDto, TeamMessagePageDto } from './team-chat.dto';
import { TeamChatService } from './team-chat.service';

@Controller('platform/team-chat')
@UseGuards(PlatformAuthGuard)
export class TeamChatController {
  constructor(private readonly chat: TeamChatService) {}
  @Get('contacts')
  contacts(@CurrentUser() user: PlatformPrincipal) { return this.chat.contacts(user); }
  @Get(':peerId/messages')
  history(@CurrentUser() user: PlatformPrincipal, @Param('peerId', ParseUUIDPipe) peerId: string, @Query() query: TeamMessagePageDto) {
    return this.chat.history(user, peerId, query.before);
  }
  @Post(':peerId/messages')
  @Throttle({ default: { limit: 40, ttl: 60_000 } })
  send(@CurrentUser() user: PlatformPrincipal, @Param('peerId', ParseUUIDPipe) peerId: string, @Body() dto: SendTeamMessageDto) {
    return this.chat.send(user, peerId, dto);
  }
  @Post(':peerId/read')
  read(@CurrentUser() user: PlatformPrincipal, @Param('peerId', ParseUUIDPipe) peerId: string, @Body() dto: ReadTeamMessagesDto) {
    return this.chat.markRead(user, peerId, dto.throughId);
  }
}
