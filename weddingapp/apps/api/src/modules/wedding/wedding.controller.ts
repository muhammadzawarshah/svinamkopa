import { Controller, Get } from '@nestjs/common';
import { WeddingService } from './wedding.service';
@Controller('wedding')
export class WeddingController {
  constructor(private readonly wedding: WeddingService) {}
  @Get() overview() { return this.wedding.overview(); }
  @Get('events') events() { return this.wedding.events(); }
  @Get('family') family() { return this.wedding.family(); }
  @Get('gallery') gallery() { return this.wedding.gallery(); }
}
