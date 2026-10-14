import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { PlatformSuperAdminGuard } from '../auth/platform-super-admin.guard';
import { CurrentUser, type PlatformPrincipal } from '../auth/platform-user.decorator';
import { MarketingService } from './marketing.service';

/**
 * The images on the public marketing page.
 *
 * Reading them is public — the landing page is public, and these are the
 * pictures on it. Changing them is the platform owner's alone.
 */
@Controller('platform/marketing')
export class MarketingController {
  constructor(private readonly marketing: MarketingService) {}

  /** What the landing page asks for on render. Overrides only. */
  @Get('images')
  images() {
    return this.marketing.overrides();
  }

  /** Every slot with its label, hint and current state, for the console. */
  @UseGuards(PlatformSuperAdminGuard)
  @Get('slots')
  slots() {
    return this.marketing.list();
  }

  @UseGuards(PlatformSuperAdminGuard)
  @Post('images/:key')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: './uploads',
        filename: (_request, file, callback) =>
          callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extname(file.originalname)}`),
      }),
      limits: { fileSize: 12 * 1024 * 1024 },
      // Photographs only. These go straight onto the front page, so a PDF or a
      // video landing in a hero slot would break it for every visitor.
      fileFilter: (_request, file, callback) => callback(null, file.mimetype.startsWith('image/')),
    }),
  )
  replace(
    @Param('key') key: string,
    @CurrentUser() user: PlatformPrincipal,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('Choose an image file (JPEG, PNG or WebP), up to 12 MB');
    return this.marketing.replace(key, `/uploads/${file.filename}`, user.email);
  }

  /** Puts a slot back to the image the product ships with. */
  @UseGuards(PlatformSuperAdminGuard)
  @Delete('images/:key')
  reset(@Param('key') key: string) {
    return this.marketing.reset(key);
  }
}
