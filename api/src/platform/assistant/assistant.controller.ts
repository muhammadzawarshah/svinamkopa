import { Body, Controller, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AssistantChatDto } from './assistant.dto';
import { AssistantService } from './assistant.service';

@Controller('assistant')
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  /** Public: the guide answers visitors before they have an account. Each call is a paid AI request, hence the tight limit. */
  @Throttle({ default: { limit: 30, ttl: 600_000 } })
  @Post('chat')
  chat(@Body() dto: AssistantChatDto) {
    return this.assistant.chat(dto);
  }
}
