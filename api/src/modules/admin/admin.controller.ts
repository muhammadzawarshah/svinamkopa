import { Body, Controller, Delete, Get, Param, Patch, Post, Put, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { TenantId } from '../../platform/tenancy/tenant.decorator';
import { AdminGuard } from './admin.guard';
import { Section } from './section.decorator';
import { AssignUploadsDto, CarouselDto, EventDto, FamilyDto, FaqDto, GalleryDto, NoteDto, PaymentDto, ReorderDto, UpdateNoteDto, UpdateWeddingDto } from './admin.dto';
import { StorageService } from '../../platform/customer-data/storage.service';
import { AdminService } from './admin.service';
import { computeImageMeta } from '../../common/image-meta';

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly admin: AdminService, private readonly storage: StorageService) {}

  @Get('dashboard') dashboard(@TenantId() tenantId: string) { return this.admin.dashboard(tenantId); }
  @Get('content') content(@TenantId() tenantId: string) { return this.admin.content(tenantId); }
  @Get('visitors') listVisitors(@TenantId() tenantId: string) { return this.admin.listVisitors(tenantId); }
  @Put('wedding') @Section('settings') updateWedding(@TenantId() tenantId: string, @Body() dto: UpdateWeddingDto) { return this.admin.updateWedding(tenantId, dto); }

  @Post('events') @Section('events') createEvent(@TenantId() tenantId: string, @Body() dto: EventDto) { return this.admin.createEvent(tenantId, dto); }
  @Patch('events/:id') @Section('events') updateEvent(@TenantId() tenantId: string, @Param('id') id: string, @Body() dto: EventDto) { return this.admin.updateEvent(tenantId, id, dto); }
  @Delete('events/:id') @Section('events') deleteEvent(@TenantId() tenantId: string, @Param('id') id: string) { return this.admin.deleteEvent(tenantId, id); }

  @Post('family') @Section('family') createFamily(@TenantId() tenantId: string, @Body() dto: FamilyDto) { return this.admin.createFamily(tenantId, dto); }
  @Patch('family/:id') @Section('family') updateFamily(@TenantId() tenantId: string, @Param('id') id: string, @Body() dto: FamilyDto) { return this.admin.updateFamily(tenantId, id, dto); }
  @Delete('family/:id') @Section('family') deleteFamily(@TenantId() tenantId: string, @Param('id') id: string) { return this.admin.deleteFamily(tenantId, id); }

  @Post('gallery') @Section('gallery') createGallery(@TenantId() tenantId: string, @Body() dto: GalleryDto) { return this.admin.createGallery(tenantId, dto); }
  @Patch('gallery/:id') @Section('gallery') updateGallery(@TenantId() tenantId: string, @Param('id') id: string, @Body() dto: GalleryDto) { return this.admin.updateGallery(tenantId, id, dto); }
  @Delete('gallery/:id') @Section('gallery') deleteGallery(@TenantId() tenantId: string, @Param('id') id: string) { return this.admin.deleteGallery(tenantId, id); }

  @Post('faqs') @Section('faqs') createFaq(@TenantId() tenantId: string, @Body() dto: FaqDto) { return this.admin.createFaq(tenantId, dto); }
  @Patch('faqs/:id') @Section('faqs') updateFaq(@TenantId() tenantId: string, @Param('id') id: string, @Body() dto: FaqDto) { return this.admin.updateFaq(tenantId, id, dto); }
  @Delete('faqs/:id') @Section('faqs') deleteFaq(@TenantId() tenantId: string, @Param('id') id: string) { return this.admin.deleteFaq(tenantId, id); }

  @Post('carousel') @Section('carousel') createCarousel(@TenantId() tenantId: string, @Body() dto: CarouselDto) { return this.admin.createCarousel(tenantId, dto); }
  @Patch('carousel/:id') @Section('carousel') updateCarousel(@TenantId() tenantId: string, @Param('id') id: string, @Body() dto: CarouselDto) { return this.admin.updateCarousel(tenantId, id, dto); }
  @Delete('carousel/:id') @Section('carousel') deleteCarousel(@TenantId() tenantId: string, @Param('id') id: string) { return this.admin.deleteCarousel(tenantId, id); }

  @Post('payments') @Section('payments') createPayment(@TenantId() tenantId: string, @Body() dto: PaymentDto) { return this.admin.createPayment(tenantId, dto); }
  @Patch('payments/:id') @Section('payments') updatePayment(@TenantId() tenantId: string, @Param('id') id: string, @Body() dto: PaymentDto) { return this.admin.updatePayment(tenantId, id, dto); }
  @Delete('payments/:id') @Section('payments') deletePayment(@TenantId() tenantId: string, @Param('id') id: string) { return this.admin.deletePayment(tenantId, id); }

  @Patch('reorder/events') @Section('events') reorderEvents(@TenantId() tenantId: string, @Body() dto: ReorderDto) { return this.admin.reorderEvents(tenantId, dto.ids); }
  @Patch('reorder/family') @Section('family') reorderFamily(@TenantId() tenantId: string, @Body() dto: ReorderDto) { return this.admin.reorderFamily(tenantId, dto.ids); }
  @Patch('reorder/carousel') @Section('carousel') reorderCarousel(@TenantId() tenantId: string, @Body() dto: ReorderDto) { return this.admin.reorderCarousel(tenantId, dto.ids); }
  @Patch('reorder/payments') @Section('payments') reorderPayments(@TenantId() tenantId: string, @Body() dto: ReorderDto) { return this.admin.reorderPayments(tenantId, dto.ids); }

  @Patch('uploads/assign-event') @Section('guest-uploads') assignUploadsToEvent(@TenantId() tenantId: string, @Body() dto: AssignUploadsDto) { return this.admin.assignUploadsToEvent(tenantId, dto); }

  @Get('notes') listNotes(@TenantId() tenantId: string) { return this.admin.listNotes(tenantId); }
  @Post('notes') @Section('notes') createNote(@TenantId() tenantId: string, @Body() dto: NoteDto) { return this.admin.createNote(tenantId, dto); }
  @Patch('notes/:id') @Section('notes') updateNote(@TenantId() tenantId: string, @Param('id') id: string, @Body() dto: UpdateNoteDto) { return this.admin.updateNote(tenantId, id, dto); }
  @Delete('notes/:id') @Section('notes') deleteNote(@TenantId() tenantId: string, @Param('id') id: string) { return this.admin.deleteNote(tenantId, id); }

  @Post('media')
  @UseInterceptors(FileInterceptor('file', {
    storage: diskStorage({
      destination: './uploads',
      filename: (_request, file, callback) => callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extname(file.originalname)}`),
    }),
    limits: { fileSize: 200 * 1024 * 1024 },
  }))
  async uploadMedia(@TenantId() tenantId: string, @UploadedFile() file: Express.Multer.File) {
    await this.storage.registerFile(tenantId,file);
    const meta = file.mimetype.startsWith('image/') ? await computeImageMeta(file.path) : {};
    return { url: `/uploads/${file.filename}`, fileName: file.originalname, size: file.size, mimeType: file.mimetype, ...meta };
  }
}
