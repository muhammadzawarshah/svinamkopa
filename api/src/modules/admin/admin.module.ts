import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessCodeEntity, AiNoteEntity, CarouselSlideEntity, FaqEntryEntity, FamilyMemberEntity, GalleryItemEntity, GuestUploadEntity, PaymentMethodEntity, SupportQuestionEntity, VisitorPreviewEntity, WeddingConfigEntity, WeddingEventEntity } from '../../database/entities';
import { AdminController } from './admin.controller';
import { AdminGuard } from './admin.guard';
import { AdminService } from './admin.service';

@Module({
  imports: [
    // AccessCodeEntity is here so AdminGuard can check a token's tokenVersion
    // against the login's current value on every request (see admin.guard.ts).
    TypeOrmModule.forFeature([WeddingConfigEntity, WeddingEventEntity, FamilyMemberEntity, GalleryItemEntity, FaqEntryEntity, GuestUploadEntity, SupportQuestionEntity, CarouselSlideEntity, AiNoteEntity, PaymentMethodEntity, VisitorPreviewEntity, AccessCodeEntity]),
    JwtModule.registerAsync({ inject: [ConfigService], useFactory: (config: ConfigService) => ({ secret: config.get('JWT_SECRET', 'dev-secret') }) }),
  ],
  controllers: [AdminController],
  providers: [AdminService, AdminGuard],
  // Re-exported so other modules (e.g. UploadsModule) can guard their own
  // admin-only routes with the same AdminGuard/JwtService instead of
  // duplicating JWT config.
  exports: [JwtModule, AdminGuard],
})
export class AdminModule {}
