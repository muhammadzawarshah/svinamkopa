import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PlatformAuthGuard } from '../auth/platform-auth.guard';
import { CurrentUser, type PlatformPrincipal } from '../auth/platform-user.decorator';
import {
  CreateTeamGroupDto,
  CreateTeamTaskDto,
  ReadTeamMessagesDto,
  SendTeamMessageDto,
  TeamMessagePageDto,
  UpdateTeamGroupDto,
} from './team-chat.dto';
import { TeamChatService } from './team-chat.service';

@Controller('platform/team-chat')
@UseGuards(PlatformAuthGuard)
export class TeamChatController {
  constructor(private readonly chat: TeamChatService) {}
  @Get('task-weddings')
  taskWeddings(@CurrentUser() user: PlatformPrincipal) { return this.chat.taskWeddings(user); }
  @Get('contacts')
  contacts(@CurrentUser() user: PlatformPrincipal) { return this.chat.contacts(user); }
  @Get('unread-count')
  unreadCount(@CurrentUser() user: PlatformPrincipal) { return this.chat.unreadSummary(user); }
  @Get('groups')
  groups(@CurrentUser() user: PlatformPrincipal) { return this.chat.listGroups(user); }
  @Post('groups')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  createGroup(@CurrentUser() user: PlatformPrincipal, @Body() dto: CreateTeamGroupDto) {
    return this.chat.createGroup(user, dto);
  }
  @Patch('groups/:groupId')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  updateGroup(
    @CurrentUser() user: PlatformPrincipal,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: UpdateTeamGroupDto,
  ) {
    return this.chat.updateGroup(user, groupId, dto);
  }
  @Delete('groups/:groupId')
  deleteGroup(@CurrentUser() user: PlatformPrincipal, @Param('groupId', ParseUUIDPipe) groupId: string) {
    return this.chat.deleteGroup(user, groupId);
  }
  @Get('groups/:groupId/messages')
  groupHistory(
    @CurrentUser() user: PlatformPrincipal,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Query() query: TeamMessagePageDto,
  ) {
    return this.chat.groupHistory(user, groupId, query.before);
  }
  @Post('groups/:groupId/messages')
  @Throttle({ default: { limit: 40, ttl: 60_000 } })
  sendGroupMessage(
    @CurrentUser() user: PlatformPrincipal,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: SendTeamMessageDto,
  ) {
    return this.chat.sendGroupMessage(user, groupId, dto);
  }
  @Post('groups/:groupId/read')
  readGroupMessages(
    @CurrentUser() user: PlatformPrincipal,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: ReadTeamMessagesDto,
  ) {
    return this.chat.markGroupRead(user, groupId, dto.throughId);
  }
  @Get('groups/:groupId/tasks')
  groupTasks(
    @CurrentUser() user: PlatformPrincipal,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ) {
    return this.chat.groupTaskList(user, groupId);
  }
  @Post('groups/:groupId/tasks')
  @Throttle({ default: { limit: 40, ttl: 60_000 } })
  createGroupTask(
    @CurrentUser() user: PlatformPrincipal,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: CreateTeamTaskDto,
  ) {
    return this.chat.createGroupTask(user, groupId, dto);
  }
  @Post('groups/:groupId/tasks/:taskId/complete')
  completeGroupTask(
    @CurrentUser() user: PlatformPrincipal,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ) {
    return this.chat.completeGroupTask(user, groupId, taskId);
  }
  @Get(':peerId/tasks')
  tasks(@CurrentUser() user: PlatformPrincipal, @Param('peerId', ParseUUIDPipe) peerId: string) {
    return this.chat.taskList(user, peerId);
  }
  @Post(':peerId/tasks')
  @Throttle({ default: { limit: 40, ttl: 60_000 } })
  createTask(@CurrentUser() user: PlatformPrincipal, @Param('peerId', ParseUUIDPipe) peerId: string, @Body() dto: CreateTeamTaskDto) {
    return this.chat.createTask(user, peerId, dto);
  }
  @Post(':peerId/tasks/:taskId/complete')
  completeTask(@CurrentUser() user: PlatformPrincipal, @Param('peerId', ParseUUIDPipe) peerId: string, @Param('taskId', ParseUUIDPipe) taskId: string) {
    return this.chat.completeTask(user, peerId, taskId);
  }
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
