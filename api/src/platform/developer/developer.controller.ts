import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import { PlatformDeveloperGuard } from './platform-developer.guard';
import { DeveloperService } from './developer.service';

@Controller('platform/developer')
@UseGuards(PlatformDeveloperGuard)
export class DeveloperController {
  constructor(private readonly developer: DeveloperService) {}
  @Get('overview')
  @Header('Cache-Control', 'no-store')
  overview() { return this.developer.overview(); }
}
