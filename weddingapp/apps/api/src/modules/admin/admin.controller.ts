import { Body, Controller, Delete, Get, Param, Patch, Post, Put, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { AdminGuard } from './admin.guard';
import { CarouselDto, EventDto, FamilyDto, FaqDto, GalleryDto, UpdateWeddingDto } from './admin.dto';
import { AdminService } from './admin.service';

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('dashboard') dashboard() { return this.admin.dashboard(); }
  @Get('content') content() { return this.admin.content(); }
  @Put('wedding') updateWedding(@Body() dto: UpdateWeddingDto) { return this.admin.updateWedding(dto); }

  @Post('events') createEvent(@Body() dto: EventDto) { return this.admin.createEvent(dto); }
  @Patch('events/:id') updateEvent(@Param('id') id: string, @Body() dto: EventDto) { return this.admin.updateEvent(id, dto); }
  @Delete('events/:id') deleteEvent(@Param('id') id: string) { return this.admin.deleteEvent(id); }

  @Post('family') createFamily(@Body() dto: FamilyDto) { return this.admin.createFamily(dto); }
  @Patch('family/:id') updateFamily(@Param('id') id: string, @Body() dto: FamilyDto) { return this.admin.updateFamily(id, dto); }
  @Delete('family/:id') deleteFamily(@Param('id') id: string) { return this.admin.deleteFamily(id); }

  @Post('gallery') createGallery(@Body() dto: GalleryDto) { return this.admin.createGallery(dto); }
  @Patch('gallery/:id') updateGallery(@Param('id') id: string, @Body() dto: GalleryDto) { return this.admin.updateGallery(id, dto); }
  @Delete('gallery/:id') deleteGallery(@Param('id') id: string) { return this.admin.deleteGallery(id); }

  @Post('faqs') createFaq(@Body() dto: FaqDto) { return this.admin.createFaq(dto); }
  @Patch('faqs/:id') updateFaq(@Param('id') id: string, @Body() dto: FaqDto) { return this.admin.updateFaq(id, dto); }
  @Delete('faqs/:id') deleteFaq(@Param('id') id: string) { return this.admin.deleteFaq(id); }

  @Post('carousel') createCarousel(@Body() dto: CarouselDto) { return this.admin.createCarousel(dto); }
  @Patch('carousel/:id') updateCarousel(@Param('id') id: string, @Body() dto: CarouselDto) { return this.admin.updateCarousel(id, dto); }
  @Delete('carousel/:id') deleteCarousel(@Param('id') id: string) { return this.admin.deleteCarousel(id); }

  @Post('media')
  @UseInterceptors(FileInterceptor('file', {
    storage: diskStorage({
      destination: './uploads',
      filename: (_request, file, callback) => callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extname(file.originalname)}`),
    }),
    limits: { fileSize: 200 * 1024 * 1024 },
  }))
  uploadMedia(@UploadedFile() file: Express.Multer.File) {
    return { url: `/uploads/${file.filename}`, fileName: file.originalname, size: file.size, mimeType: file.mimetype };
  }
}
