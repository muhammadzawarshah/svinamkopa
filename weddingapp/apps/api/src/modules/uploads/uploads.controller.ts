import { Body, Controller, Delete, Get, Param, Patch, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { CreateUploadDto, ModerateUploadDto } from './dto/upload.dto';
import { UploadsService } from './uploads.service';
@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploads: UploadsService) {}
  @Get() list() { return this.uploads.list(); }
  // Public: only approved memories, shown to every guest. (Declared before
  // `:id` so the literal path wins over the param route.)
  @Get('approved') approved() { return this.uploads.listApproved(); }
  // Lets an uploader check the status of their own upload by id.
  @Get(':id') getOne(@Param('id') id: string) { return this.uploads.findOne(id); }
  @Post() create(@Body() dto: CreateUploadDto) { return this.uploads.create(dto); }
  @Post('file')
  @UseInterceptors(FileInterceptor('file', {
    storage: diskStorage({ destination: './uploads', filename: (_request, file, callback) => callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extname(file.originalname)}`) }),
    limits: { fileSize: 200 * 1024 * 1024 },
  }))
  uploadFile(@UploadedFile() file: Express.Multer.File) { return { url: `/uploads/${file.filename}`, fileName: file.originalname, size: file.size, mimeType: file.mimetype }; }
  @Patch(':id/moderate') moderate(@Param('id') id: string, @Body() dto: ModerateUploadDto) { return this.uploads.moderate(id, dto); }
  @Delete(':id') remove(@Param('id') id: string) { return this.uploads.remove(id); }
}
