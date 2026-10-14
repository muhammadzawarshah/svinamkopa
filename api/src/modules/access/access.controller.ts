import { Body, Controller, Get, Headers, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { TenantId } from '../../platform/tenancy/tenant.decorator';
import { AccessService } from './access.service';
import { RegisterVisitorDto } from './access.dto';

@Controller('access')
export class AccessController {
  constructor(private readonly access: AccessService) {}

  /** Resolves the caller's IP the same way for every access endpoint. */
  private resolveIp(request: Request, clientIp?: string) {
    const forwarded = request.headers['x-forwarded-for'];
    const forwardedIp = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0]?.trim();
    return clientIp || forwardedIp || request.ip || request.socket.remoteAddress || 'unknown';
  }

  @Get('preview')
  preview(@TenantId() tenantId: string, @Req() request: Request, @Headers('x-client-ip') clientIp?: string) {
    return this.access.preview(tenantId, this.resolveIp(request, clientIp));
  }

  @Throttle({ default: { limit: 10, ttl: 900_000 } })
  @Post('register')
  register(
    @TenantId() tenantId: string,
    @Body() dto: RegisterVisitorDto,
    @Req() request: Request,
    @Headers('x-client-ip') clientIp?: string,
  ) {
    return this.access.register(tenantId, this.resolveIp(request, clientIp), dto.name);
  }
}
