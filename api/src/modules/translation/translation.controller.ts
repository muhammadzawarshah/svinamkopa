import { BadRequestException, Body, Controller, Delete, Get, Header, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, Length } from 'class-validator';
import { PlatformSuperAdminGuard } from '../../platform/auth/platform-super-admin.guard';
import { CurrentUser, type PlatformPrincipal } from '../../platform/auth/platform-user.decorator';
import { TranslationService, type Lang } from './translation.service';

export class TranslateDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  texts?: string[];

  @IsOptional()
  @IsString()
  text?: string;

  @IsString()
  @IsIn(['en', 'lv'])
  targetLang!: Lang;

  /** Where the text is shown, e.g. the page address. Only helps the AI. */
  @IsOptional()
  @IsString()
  @Length(0, 200)
  context?: string;
}

export class CorrectTranslationDto {
  @IsString()
  @IsIn(['en', 'lv'])
  lang!: Lang;

  @IsString()
  @Length(1, 4000)
  source!: string;

  @IsString()
  @Length(1, 4000)
  translated!: string;
}

export class UpdateTranslationDto {
  @IsString()
  @Length(1, 4000)
  translated!: string;
}

const HASH = /^[0-9a-f]{64}$/;

@Controller('translation')
export class TranslationController {
  constructor(private readonly translation: TranslationService) {}

  @Get('status')
  getStatus() {
    return this.translation.getStatus();
  }

  @Post('translate')
  async translate(@Body() body: TranslateDto) {
    const targetLang = body.targetLang || 'en';
    if (body.texts && Array.isArray(body.texts) && body.texts.length > 0) {
      const translations = await this.translation.translateMany(body.texts, targetLang, body.context);
      return { translations, targetLang };
    }
    if (typeof body.text === 'string' && body.text.trim()) {
      const translation = await this.translation.translate(body.text, targetLang, body.context);
      return { translation, targetLang };
    }
    return { translations: body.texts ?? [], targetLang };
  }

  /** Super admin corrections, applied by the website over its built-in text. */
  @Get('corrections')
  @Header('Cache-Control', 'public, max-age=60')
  corrections(@Query('lang') lang?: string) {
    return this.translation.corrections(lang ?? 'lv');
  }

  // ---- Super admin ----------------------------------------------------------

  @UseGuards(PlatformSuperAdminGuard)
  @Get('admin/entries')
  list(
    @Query('lang') lang?: string,
    @Query('search') search?: string,
    @Query('origin') origin?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.translation.list({
      lang: lang ?? 'lv',
      search,
      origin,
      page: Number(page) || 1,
      pageSize: Number(pageSize) || 50,
    });
  }

  @UseGuards(PlatformSuperAdminGuard)
  @Post('admin/entries')
  correct(@Body() dto: CorrectTranslationDto, @CurrentUser() user: PlatformPrincipal) {
    return this.translation.correct(dto.lang, dto.source, dto.translated, user.email);
  }

  @UseGuards(PlatformSuperAdminGuard)
  @Patch('admin/entries/:hash')
  update(@Param('hash') hash: string, @Body() dto: UpdateTranslationDto, @CurrentUser() user: PlatformPrincipal) {
    return this.translation.update(this.hash(hash), dto.translated, user.email);
  }

  @UseGuards(PlatformSuperAdminGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('admin/entries/:hash/retranslate')
  retranslate(@Param('hash') hash: string) {
    return this.translation.retranslate(this.hash(hash));
  }

  @UseGuards(PlatformSuperAdminGuard)
  @Delete('admin/entries/:hash')
  remove(@Param('hash') hash: string) {
    return this.translation.remove(this.hash(hash));
  }

  private hash(value: string) {
    if (!HASH.test(value)) throw new BadRequestException('Invalid translation id');
    return value;
  }
}
