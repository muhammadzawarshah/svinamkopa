import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FamilyMemberEntity, GalleryItemEntity, WeddingConfigEntity, WeddingEventEntity } from '../../database/entities';
import { WeddingController } from './wedding.controller';
import { WeddingService } from './wedding.service';
@Module({ imports: [TypeOrmModule.forFeature([WeddingConfigEntity, WeddingEventEntity, FamilyMemberEntity, GalleryItemEntity])], controllers: [WeddingController], providers: [WeddingService], exports: [WeddingService] })
export class WeddingModule {}
