import { Body, Controller, Get, Post } from '@nestjs/common';
import { IsArray, IsIn, IsOptional, IsString } from 'class-validator';
import { TranslationService, type Lang } from './translation.service';

export class TranslateDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  texts?: string[];

  @IsOptional()
  @IsString()
  text?: string;

  @IsString()
  @IsIn(['en', 'lv'])
  targetLang!: Lang;
}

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
      const translations = await this.translation.translateMany(body.texts, targetLang);
      return { translations, targetLang };
    }
    if (typeof body.text === 'string' && body.text.trim()) {
      const translation = await this.translation.translate(body.text, targetLang);
      return { translation, targetLang };
    }
    return { translations: body.texts ?? [], targetLang };
  }
}
