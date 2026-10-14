import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CarouselSlideEntity, FaqEntryEntity, FamilyMemberEntity, GalleryItemEntity, GuestUploadEntity, SupportQuestionEntity, WeddingConfigEntity, WeddingEventEntity } from '../../database/entities';
import { AdminController } from './admin.controller';
import { AdminGuard } from './admin.guard';
import { AdminService } from './admin.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([WeddingConfigEntity, WeddingEventEntity, FamilyMemberEntity, GalleryItemEntity, FaqEntryEntity, GuestUploadEntity, SupportQuestionEntity, CarouselSlideEntity]),
    JwtModule.registerAsync({ inject: [ConfigService], useFactory: (config: ConfigService) => ({ secret: config.get('JWT_SECRET', 'dev-secret') }) }),
  ],
  controllers: [AdminController],
  providers: [AdminService, AdminGuard],
})
export class AdminModule {}
