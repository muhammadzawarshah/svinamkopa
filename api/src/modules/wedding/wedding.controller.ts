import { Controller, Get, Query } from '@nestjs/common';
import { TenantId } from '../../platform/tenancy/tenant.decorator';
import { WeddingService } from './wedding.service';
import { TranslationService } from '../translation/translation.service';

@Controller('wedding')
export class WeddingController {
  constructor(private readonly wedding: WeddingService) {}

  /** Normalises the ?lang= query to a supported code (defaults to English). */
  private lang(value?: string): string {
    return TranslationService.isSupported(value) ? value : 'en';
  }

  @Get() overview(@TenantId() tenantId: string, @Query('lang') lang?: string) { return this.wedding.overview(tenantId, this.lang(lang)); }
  @Get('events') events(@TenantId() tenantId: string, @Query('lang') lang?: string) { return this.wedding.events(tenantId, this.lang(lang)); }
  @Get('family') family(@TenantId() tenantId: string, @Query('lang') lang?: string) { return this.wedding.family(tenantId, this.lang(lang)); }
  @Get('gallery') gallery(@TenantId() tenantId: string, @Query('lang') lang?: string, @Query('eventId') eventId?: string) { return this.wedding.gallery(tenantId, this.lang(lang), eventId); }
  @Get('carousel') carousel(@TenantId() tenantId: string, @Query('lang') lang?: string) { return this.wedding.carousel(tenantId, this.lang(lang)); }
  @Get('payment-methods') paymentMethods(@TenantId() tenantId: string, @Query('lang') lang?: string) { return this.wedding.paymentMethods(tenantId, this.lang(lang)); }
}
