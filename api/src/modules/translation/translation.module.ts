import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TranslationCacheEntity } from '../../database/entities';
import { TranslationService } from './translation.service';

@Module({
  imports: [TypeOrmModule.forFeature([TranslationCacheEntity])],
  providers: [TranslationService],
  exports: [TranslationService],
})
export class TranslationModule {}
