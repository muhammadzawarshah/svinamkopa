import { Body, Controller, Get, Header, Param, Put, UseGuards } from '@nestjs/common';
import { IsObject } from 'class-validator';
import { PlatformSuperAdminGuard } from '../auth/platform-super-admin.guard';
import { CurrentUser, type PlatformPrincipal } from '../auth/platform-user.decorator';
import { LandingCopyService } from './landing-copy.service';

export class SaveLandingCopyDto {
  /** Field path → new text, or null to restore the original. */
  @IsObject() changes!: Record<string, string | null>;
}

/**
 * The landing page's text. Reading is public (it is the public front page);
 * changing it is the platform owner's alone.
 */
@Controller('platform/landing-copy')
export class LandingCopyController {
  constructor(private readonly copy: LandingCopyService) {}

  @Get()
  @Header('Cache-Control', 'public, max-age=30')
  overrides() {
    return this.copy.overrides();
  }

  @UseGuards(PlatformSuperAdminGuard)
  @Get('details')
  details() {
    return this.copy.details();
  }

  @UseGuards(PlatformSuperAdminGuard)
  @Put(':lang')
  save(@Param('lang') lang: string, @Body() dto: SaveLandingCopyDto, @CurrentUser() user: PlatformPrincipal) {
    return this.copy.save(lang, dto.changes, user.email);
  }
}
