import { BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, Res, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { createReadStream } from 'fs';
import { diskStorage, memoryStorage } from 'multer';
import { extname } from 'path';
import { TenantId } from '../../platform/tenancy/tenant.decorator';
import { AdminGuard } from '../admin/admin.guard';
import { SuperAdminGuard } from '../access-codes/super-admin.guard';
import { CreateCommentDto, CreateUploadDto, ReactDto, ReportContentDto } from './dto/upload.dto';
import { StorageService } from '../../platform/customer-data/storage.service';
import { UploadsService } from './uploads.service';
import { PostGroupingService } from './post-grouping.service';
import { computeImageMeta } from '../../common/image-meta';
import { WatermarkedDownloadService } from './watermarked-download.service';
import { CHUNK_UPLOAD_SIZE, ChunkedUploadService, type ChunkUploadInit } from './chunked-upload.service';
@Controller('uploads')
export class UploadsController {
  constructor(
    private readonly storage: StorageService,
    private readonly uploads: UploadsService,
    private readonly grouping: PostGroupingService,
    private readonly watermarkedDownloads: WatermarkedDownloadService,
    private readonly chunkedUploads: ChunkedUploadService,
  ) {}
  // Admin only — returns every status including pending and rejected, which
  // is exactly content an organiser decided not to show. Public consumers use
  // GET /uploads/approved below.
  @UseGuards(AdminGuard)
  @Get() list(@TenantId() tenantId: string) { return this.uploads.list(tenantId); }
  // Public: only approved memories, shown to every guest. (Declared before
  // `:id` so the literal path wins over the param route.)
  @Get('approved') approved(
    @TenantId() tenantId: string,
    @Query('eventId') eventId?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('order') order?: string,
    @Query('lang') lang?: string,
  ) {
    return this.uploads.listApproved(tenantId, eventId, {
      limit: limit !== undefined ? Number(limit) : undefined,
      offset: offset !== undefined ? Number(offset) : undefined,
      order: order === 'asc' ? 'ASC' : order === 'desc' ? 'DESC' : undefined,
      lang,
    });
  }
  // Public Story stream. It is deliberately separate from the post feed and
  // exposes approved rows only.
  @Get('stories') stories(
    @TenantId() tenantId: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('lang') lang?: string,
  ) {
    return this.uploads.listApprovedStories(tenantId, {
      limit: limit !== undefined ? Number(limit) : undefined,
      offset: offset !== undefined ? Number(offset) : undefined,
      lang,
    });
  }
  // Public: approved memories grouped into posts at request time — no stored
  // posts, no migration. `event` takes an event id, 'all' (default) or 'none'
  // for untagged. `reactor` is the calling device, used only for myReaction.
  @Get('feed') feed(
    @TenantId() tenantId: string,
    @Query('event') event?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('reactor') reactor?: string,
    @Query('lang') lang?: string,
  ) {
    return this.grouping.feed({
      tenantId,
      event,
      limit: limit !== undefined ? Number(limit) : undefined,
      offset: offset !== undefined ? Number(offset) : undefined,
      reactor,
      lang,
    });
  }
  // Site-wide totals for the memories page hero (not affected by pagination).
  @Get('approved/summary') approvedSummary(@TenantId() tenantId: string) { return this.uploads.approvedSummary(tenantId); }
  // Batch emoji-reaction counts for the memory wall: ?ids=a,b,c&reactor=xxx.
  @Get('reactions') reactions(@TenantId() tenantId: string, @Query('ids') ids?: string, @Query('reactor') reactor?: string) {
    const list = (ids ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 300);
    return this.uploads.reactionsFor(tenantId, list, reactor);
  }
  @Get(':id/comments') comments(@TenantId() tenantId: string, @Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.uploads.commentsForPost(tenantId, id);
  }
  // Public: any guest can flag a post or comment as objectionable. It lands
  // in the couple's admin inbox beside the assistant's forwarded questions.
  @Throttle({ default: { limit: 10, ttl: 600_000 } })
  @Post(':id/report') report(
    @TenantId() tenantId: string,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ReportContentDto,
  ) {
    return this.uploads.report(tenantId, id, dto);
  }
  @Throttle({ default: { limit: 20, ttl: 600_000 } })
  @Post(':id/comments') comment(
    @TenantId() tenantId: string,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: CreateCommentDto,
  ) {
    return this.uploads.createComment(tenantId, id, dto);
  }
  @Throttle({ default: { limit: 15, ttl: 600_000 } })
  @Get(':id/download')
  async download(
    @TenantId() tenantId: string,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const file = await this.watermarkedDownloads.prepare(tenantId, id);
    response.set({
      'Content-Type': file.mimeType,
      'Content-Length': String(file.size),
      'Content-Disposition': 'attachment; filename=' + file.fileName,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(createReadStream(file.path));
  }
  // Lets an uploader check the status of their own upload by id.
  @Get(':id') getOne(@TenantId() tenantId: string, @Param('id') id: string) { return this.uploads.findOne(tenantId, id); }
  // Toggle this device's emoji reaction on a memory.
  @Throttle({ default: { limit: 40, ttl: 60_000 } })
  @Post(':id/reactions') react(@TenantId() tenantId: string, @Param('id') id: string, @Body() dto: ReactDto) {
    return this.uploads.toggleReaction(tenantId, id, dto.emoji, dto.reactorId);
  }
  @Throttle({ default: { limit: 200, ttl: 600_000 } })
  @Post() create(@TenantId() tenantId: string, @Body() dto: CreateUploadDto) {
    if (dto.voiceNoteUrl && !dto.voiceNoteUrl.startsWith('/uploads/')) {
      throw new BadRequestException('Invalid voice note URL');
    }
    if (dto.mediaType === 'video') dto.voiceNoteUrl = undefined;
    return this.uploads.create(tenantId, dto);
  }
  @Throttle({ default: { limit: 20, ttl: 600_000 } })
  @Post('voice')
  @UseInterceptors(FileInterceptor('file', {
    storage: diskStorage({ destination: './uploads', filename: (_request, file, callback) => callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extname(file.originalname)}`) }),
    limits: { fileSize: 15 * 1024 * 1024 },
    fileFilter: (_request, file, callback) => callback(null, file.mimetype.startsWith('audio/')),
  }))
  async uploadVoice(@TenantId() tenantId: string, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Please upload a supported audio recording');
    await this.storage.registerFile(tenantId,file);
    return { url: `/uploads/${file.filename}`, fileName: file.originalname, size: file.size, mimeType: file.mimetype };
  }
  // Large guest media is split into small, independently retried requests.
  // This avoids restarting an entire iPhone video after a brief connection
  // drop and keeps every request comfortably below reverse-proxy body limits.
  @Throttle({ default: { limit: 200, ttl: 600_000 } })
  @Post('file/init')
  initialiseChunkedUpload(@TenantId() tenantId: string, @Body() body: ChunkUploadInit) {
    return this.chunkedUploads.initialise(tenantId,body);
  }
  @Throttle({ default: { limit: 1500, ttl: 600_000 } })
  @Post('file/chunk/:id/:index')
  @UseInterceptors(FileInterceptor('chunk', {
    storage: memoryStorage(),
    // Busboy/Multer can flag a part that lands exactly on its byte ceiling as
    // truncated. Keep transport headroom above the 4 MB protocol chunk; the
    // service still validates every received part against the exact expected
    // byte count before it is written.
    limits: { fileSize: CHUNK_UPLOAD_SIZE + 64 * 1024 },
  }))
  uploadChunk(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Param('index') index: string,
    @UploadedFile() chunk?: Express.Multer.File,
  ) {
    if (!chunk) throw new BadRequestException('Upload chunk is missing');
    return this.chunkedUploads.saveChunk(tenantId,id, index, chunk.buffer);
  }
  @Throttle({ default: { limit: 200, ttl: 600_000 } })
  @Post('file/complete/:id')
  completeChunkedUpload(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.chunkedUploads.complete(tenantId,id);
  }
  @Throttle({ default: { limit: 200, ttl: 600_000 } })
  @Post('file')
  @UseInterceptors(FileInterceptor('file', {
    storage: diskStorage({ destination: './uploads', filename: (_request, file, callback) => callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extname(file.originalname)}`) }),
    limits: { fileSize: 200 * 1024 * 1024 },
  }))
  async uploadFile(@TenantId() tenantId: string, @UploadedFile() file: Express.Multer.File) {
    await this.storage.registerFile(tenantId,file);
    const meta = file.mimetype.startsWith('image/') ? await computeImageMeta(file.path) : {};
    return { url: `/uploads/${file.filename}`, fileName: file.originalname, size: file.size, mimeType: file.mimetype, ...meta };
  }
  // Both routes below mutate/delete a guest's photo and must never be reachable
  // without an admin session — previously unguarded, so any caller with the id
  // could approve, reject, or permanently delete anyone's memory.
  @UseGuards(SuperAdminGuard)
  @Delete(':id') remove(@TenantId() tenantId: string, @Param('id') id: string) { return this.uploads.remove(tenantId, id); }
}
