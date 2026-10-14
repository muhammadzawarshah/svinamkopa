import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AdminGuard } from '../admin/admin.guard';
import { TenantId } from '../../platform/tenancy/tenant.decorator';
import { ChatbotService } from './chatbot.service';
import { AnswerQuestionDto, AskQuestionDto } from './dto/chatbot.dto';
@Controller('chatbot')
export class ChatbotController {
  constructor(private readonly chatbot: ChatbotService) {}
  @Throttle({ default: { limit: 30, ttl: 600_000 } })
  @Post('ask') ask(@TenantId() tenantId: string, @Body() dto: AskQuestionDto) { return this.chatbot.ask(tenantId, dto); }
  // Guest support questions (name + question text) were previously readable,
  // and answerable, by anyone with no session at all.
  @UseGuards(AdminGuard)
  @Get('handoffs') handoffs(@TenantId() tenantId: string) { return this.chatbot.handoffs(tenantId); }
  @UseGuards(AdminGuard)
  @Patch('handoffs/:id/answer') answer(@TenantId() tenantId: string, @Param('id') id: string, @Body() dto: AnswerQuestionDto) { return this.chatbot.answer(tenantId, id, dto); }
}
