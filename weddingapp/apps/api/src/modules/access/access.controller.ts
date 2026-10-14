import { Controller, Get, Headers, Req } from '@nestjs/common';
import type { Request } from 'express';
import { AccessService } from './access.service';

@Controller('access')
export class AccessController {
  constructor(private readonly access: AccessService) {}

  @Get('preview')
  preview(@Req() request: Request, @Headers('x-client-ip') clientIp?: string) {
    const forwarded = request.headers['x-forwarded-for'];
    const forwardedIp = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0]?.trim();
    const ip = clientIp || forwardedIp || request.ip || request.socket.remoteAddress || 'unknown';
    return this.access.preview(ip);
  }
}
