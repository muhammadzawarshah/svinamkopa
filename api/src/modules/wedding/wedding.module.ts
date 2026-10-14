import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CarouselSlideEntity, FamilyMemberEntity, GalleryItemEntity, GuestUploadEntity, PaymentMethodEntity, WeddingConfigEntity, WeddingEventEntity } from '../../database/entities';
import { WeddingController } from './wedding.controller';
import { WeddingService } from './wedding.service';
import { TranslationModule } from '../translation/translation.module';
@Module({ imports: [TypeOrmModule.forFeature([WeddingConfigEntity, WeddingEventEntity, FamilyMemberEntity, GalleryItemEntity, CarouselSlideEntity, PaymentMethodEntity, GuestUploadEntity]), TranslationModule], controllers: [WeddingController], providers: [WeddingService], exports: [WeddingService] })
export class WeddingModule {}
