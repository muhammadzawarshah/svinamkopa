import { Body, Controller, Delete, Get, Header, Patch, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsObject } from 'class-validator';
import { PlatformAuthGuard } from '../auth/platform-auth.guard';
import { CurrentUser, type PlatformPrincipal } from '../auth/platform-user.decorator';
import { WorkspaceThemeService } from './workspace-theme.service';
class SaveWorkspaceThemeDto { @IsObject() colors!: Record<string, unknown>; }
class SaveWorkspaceDesignDto { @IsObject() content!: Record<string, unknown>; }
@Controller('platform/workspace-theme')
@UseGuards(PlatformAuthGuard)
export class WorkspaceThemeController {
  constructor(private readonly themes: WorkspaceThemeService) {}
  @Get() @Header('Cache-Control', 'private, no-store')
  get(@CurrentUser() user: PlatformPrincipal) { return this.themes.get(user); }
  @Patch()
  save(@CurrentUser() user: PlatformPrincipal, @Body() dto: SaveWorkspaceThemeDto) { return this.themes.save(user, dto.colors); }
  @Delete()
  reset(@CurrentUser() user: PlatformPrincipal) { return this.themes.reset(user); }
  @Get('design') @Header('Cache-Control', 'private, no-store')
  getDesign(@CurrentUser() user: PlatformPrincipal) { return this.themes.getDesign(user); }
  @Patch('design')
  saveDesign(@CurrentUser() user: PlatformPrincipal, @Body() dto: SaveWorkspaceDesignDto) { return this.themes.saveDesign(user, dto.content); }
  @Delete('design')
  resetDesign(@CurrentUser() user: PlatformPrincipal) { return this.themes.resetDesign(user); }
  @Post('media')
  @UseInterceptors(FileInterceptor('file'))
  uploadImage(@CurrentUser() user: PlatformPrincipal, @UploadedFile() file?: Express.Multer.File) { return this.themes.uploadImage(user, file); }
}
