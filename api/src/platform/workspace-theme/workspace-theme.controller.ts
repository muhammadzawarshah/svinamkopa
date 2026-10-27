import { Body, Controller, Delete, Get, Header, Patch, UseGuards } from '@nestjs/common';
import { IsObject } from 'class-validator';
import { PlatformAuthGuard } from '../auth/platform-auth.guard';
import { CurrentUser, type PlatformPrincipal } from '../auth/platform-user.decorator';
import { WorkspaceThemeService } from './workspace-theme.service';
class SaveWorkspaceThemeDto { @IsObject() colors!: Record<string, unknown>; }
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
}
