import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FaqEntryEntity, SupportQuestionEntity } from '../../database/entities';
import { WeddingModule } from '../wedding/wedding.module';
import { ChatbotController } from './chatbot.controller';
import { ChatbotService } from './chatbot.service';
@Module({ imports: [TypeOrmModule.forFeature([FaqEntryEntity, SupportQuestionEntity]), WeddingModule], controllers: [ChatbotController], providers: [ChatbotService], exports: [ChatbotService] })
export class ChatbotModule {}
