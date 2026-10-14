import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessCodeEntity, GuestUploadEntity, MemoryReactionEntity, WeddingEventEntity } from '../../database/entities';
import { AdminModule } from '../admin/admin.module';
import { AccessCodesModule } from '../access-codes/access-codes.module';
import { TranslationModule } from '../translation/translation.module';
import { UploadsController } from './uploads.controller';
import { UploadsService } from './uploads.service';
import { PostGroupingService } from './post-grouping.service';
import { WatermarkedDownloadService } from './watermarked-download.service';
import { ChunkedUploadService } from './chunked-upload.service';
import { MediaOptimizationService } from './media-optimization.service';
@Module({
  // AccessCodeEntity is needed here (not just in AdminModule) because
  // @UseGuards(AdminGuard) on this controller resolves AdminGuard's own
  // dependencies against this module's injector, not AdminModule's — Nest
  // does not walk into an imported module to satisfy a cross-module guard's
  // constructor deps.
  imports: [TypeOrmModule.forFeature([GuestUploadEntity, MemoryReactionEntity, AccessCodeEntity, WeddingEventEntity]), AdminModule, AccessCodesModule, TranslationModule],
  controllers: [UploadsController],
  providers: [UploadsService, PostGroupingService, WatermarkedDownloadService, ChunkedUploadService, MediaOptimizationService],
  exports: [UploadsService, PostGroupingService],
})
export class UploadsModule {}
