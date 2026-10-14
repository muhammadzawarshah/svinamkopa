import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessCodeEntity, AiNoteEntity, FaqEntryEntity, SupportQuestionEntity } from '../../database/entities';
import { AdminModule } from '../admin/admin.module';
import { WeddingModule } from '../wedding/wedding.module';
import { ChatbotController } from './chatbot.controller';
import { ChatbotService } from './chatbot.service';
@Module({
  // AccessCodeEntity is needed here for the same reason as in UploadsModule —
  // @UseGuards(AdminGuard) resolves the guard's deps against this module.
  imports: [TypeOrmModule.forFeature([FaqEntryEntity, SupportQuestionEntity, AiNoteEntity, AccessCodeEntity]), WeddingModule, AdminModule],
  controllers: [ChatbotController],
  providers: [ChatbotService],
  exports: [ChatbotService],
})
export class ChatbotModule {}
