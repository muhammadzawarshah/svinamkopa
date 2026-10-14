import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ChatbotService } from './chatbot.service';
import { AnswerQuestionDto, AskQuestionDto } from './dto/chatbot.dto';
@Controller('chatbot')
export class ChatbotController {
  constructor(private readonly chatbot: ChatbotService) {}
  @Post('ask') ask(@Body() dto: AskQuestionDto) { return this.chatbot.ask(dto); }
  @Get('handoffs') handoffs() { return this.chatbot.handoffs(); }
  @Patch('handoffs/:id/answer') answer(@Param('id') id: string, @Body() dto: AnswerQuestionDto) { return this.chatbot.answer(id, dto); }
}
