import { FilesInterceptor } from '@nestjs/platform-express';
import { Body, Controller, Delete, Get, Header, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query, Res, UseGuards, BadRequestException, UploadedFiles, UseInterceptors } from '@nestjs/common';
import type { Response } from 'express';
import { PlatformSuperAdminGuard } from '../auth/platform-super-admin.guard';
import { CurrentUser, type PlatformPrincipal } from '../auth/platform-user.decorator';
import { MailboxesService } from './mailboxes.service';
import { BulkMessageActionDto, MailboxDto, MessageActionDto, SendDto } from './mailboxes.dto';
@Controller('platform/admin/mailboxes')
@UseGuards(PlatformSuperAdminGuard)
export class MailboxesController {
  constructor(private readonly mail: MailboxesService) {}
  private folder(value?: string) { if (!value || value.length > 500 || /[\r\n\0]/.test(value)) throw new BadRequestException('Choose a valid folder'); return value; }
  private validity(value?: string) { if (!value || !/^\d+$/.test(value)) throw new BadRequestException('Refresh the message list first'); return value; }
  @Header('Cache-Control', 'no-store')
  @Get() list() { return this.mail.list(); }
  @Header('Cache-Control', 'no-store')
  @Post() create(@Body() dto: MailboxDto, @CurrentUser() user: PlatformPrincipal) { return this.mail.save(dto, user.id); }
  @Header('Cache-Control', 'no-store')
  @Patch(':id') save(@Param('id', ParseUUIDPipe) id: string, @Body() dto: MailboxDto, @CurrentUser() user: PlatformPrincipal) { return this.mail.save(dto, user.id, id); }
  @Header('Cache-Control', 'no-store')
  @Delete(':id') remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: PlatformPrincipal) { return this.mail.remove(id,user.id); }
  @Header('Cache-Control', 'no-store')
  @Post(':id/test') test(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: PlatformPrincipal) { return this.mail.test(id,user.id); }
  @Header('Cache-Control', 'no-store')
  @Get(':id/folders') folders(@Param('id', ParseUUIDPipe) id: string) { return this.mail.folders(id); }
  @Header('Cache-Control', 'no-store')
  @Get(':id/messages') messages(@Param('id', ParseUUIDPipe) id: string, @Query('folder') folder: string, @Query('page') page?: string, @Query('search') search?: string) {
    const n = Number(page || 1); if (!Number.isSafeInteger(n) || n < 1 || n > 100000 || (search?.length || 0) > 200) throw new BadRequestException('Invalid search or page');
    return this.mail.messages(id,this.folder(folder),n,search || '');
  }
  @Header('Cache-Control', 'no-store')
  @Get(':id/messages/:uid') message(@Param('id', ParseUUIDPipe) id: string, @Param('uid', ParseIntPipe) uid: number, @Query('folder') folder: string, @Query('validity') validity: string, @CurrentUser() user: PlatformPrincipal) { return this.mail.message(id,this.folder(folder),uid,this.validity(validity),user.id); }
  @Header('Cache-Control', 'no-store')
  @Post(':id/messages/bulk') bulkAction(@Param('id', ParseUUIDPipe) id: string, @Query('folder') folder: string, @Query('validity') validity: string, @Body() dto: BulkMessageActionDto, @CurrentUser() user: PlatformPrincipal) { return this.mail.bulkAction(id, this.folder(folder), this.validity(validity), dto, user.id); }
  @Header('Cache-Control', 'no-store')
  @Patch(':id/messages/:uid') action(@Param('id', ParseUUIDPipe) id: string, @Param('uid', ParseIntPipe) uid: number, @Query('folder') folder: string, @Query('validity') validity: string, @Body() dto: MessageActionDto, @CurrentUser() user: PlatformPrincipal) { return this.mail.action(id,this.folder(folder),uid,this.validity(validity),dto,user.id); }
  @Header('Cache-Control', 'no-store')
  @Get(':id/messages/:uid/attachments/:index/preview')
  attachmentPreview(@Param('id', ParseUUIDPipe) id: string, @Param('uid', ParseIntPipe) uid: number, @Param('index', ParseIntPipe) index: number, @Query('folder') folder: string, @Query('validity') validity: string, @CurrentUser() user: PlatformPrincipal) {
    return this.mail.attachmentPreview(id, this.folder(folder), uid, this.validity(validity), index, user.id);
  }
  @Header('Cache-Control', 'no-store')
  @Get(':id/messages/:uid/attachments/:index')
  async attachment(@Param('id', ParseUUIDPipe) id: string, @Param('uid', ParseIntPipe) uid: number, @Param('index', ParseIntPipe) index: number, @Query('folder') folder: string, @Query('validity') validity: string, @Query('inline') inline: string | undefined, @CurrentUser() user: PlatformPrincipal, @Res() res: Response) {
    const a = await this.mail.attachment(id,this.folder(folder),uid,this.validity(validity),index,user.id);
    const safeInline = inline === '1' && /^(application\/pdf|image\/(png|jpeg|gif|webp)|video\/(mp4|webm)|audio\/(mpeg|wav|ogg|mp4)|text\/(plain|csv))$/.test((a.contentType || '').toLowerCase());
    res.setHeader('Cache-Control','no-store'); res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Type', safeInline ? a.contentType : 'application/octet-stream');
    res.setHeader('Content-Disposition',`${safeInline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(a.filename || 'attachment').replace(/'/g,'%27')}`);
    res.send(a.content);
  }
  private files(files?: Express.Multer.File[]) {
    if ((files || []).reduce((n,f) => n+f.size,0) > 10*1024*1024) throw new BadRequestException('Attachments must total at most 10 MB');
    return (files || []).map(f => ({ filename: f.originalname.replace(/[\\/\r\n\0]/g,'_').slice(0,200), content: f.buffer }));
  }
  @Header('Cache-Control', 'no-store')
  @Post(':id/send')
  @UseInterceptors(FilesInterceptor('attachments', 5, { limits: { fileSize: 5*1024*1024, files: 5, fields: 11, fieldSize: 220000 } }))
  send(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SendDto, @CurrentUser() user: PlatformPrincipal, @UploadedFiles() files?: Express.Multer.File[]) { return this.mail.send(id,dto,user.id,false,this.files(files)); }
  @Header('Cache-Control', 'no-store')
  @Post(':id/drafts')
  @UseInterceptors(FilesInterceptor('attachments', 5, { limits: { fileSize: 5*1024*1024, files: 5, fields: 11, fieldSize: 220000 } }))
  draft(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SendDto, @CurrentUser() user: PlatformPrincipal, @UploadedFiles() files?: Express.Multer.File[]) { return this.mail.send(id,dto,user.id,true,this.files(files)); }
}
