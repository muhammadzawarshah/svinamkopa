import { Body, Controller, HttpException, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { PlatformAuthGuard } from '../../platform/auth/platform-auth.guard';
import { CurrentUser, type PlatformPrincipal } from '../../platform/auth/platform-user.decorator';
import { TenantId } from '../../platform/tenancy/tenant.decorator';
import { AuthService } from './auth.service';
import { LoginAttemptTracker } from './login-attempt-tracker.service';
import { LoginCodeDto } from './dto/login-code.dto';
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly attempts: LoginAttemptTracker,
  ) {}

  /** Same IP-resolution approach as AccessController, for consistent logging. */
  private resolveIp(request: Request): string {
    const forwarded = request.headers['x-forwarded-for'];
    const forwardedIp = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0]?.trim();
    return forwardedIp || request.ip || request.socket.remoteAddress || 'unknown';
  }

  // A 4-digit code is only 10,000 combinations — without this, it's brute-forceable
  // in seconds. 5 attempts per 15 minutes per IP.
  @Throttle({ default: { limit: 5, ttl: 900_000 } })
  @Post('code-login')
  async login(@TenantId() tenantId: string, @Body() dto: LoginCodeDto, @Req() request: Request) {
    // Second, global layer on top of the per-IP throttle above: a distributed
    // attacker spreads guesses across many IPs, each under that limit alone.
    if (this.attempts.isLocked()) {
      throw new HttpException('Too many login attempts. Please try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
    try {
      return await this.authService.login(tenantId, dto.code);
    } catch (error) {
      // Only a real credential failure counts — never a request rejected by
      // the lockout itself, or that would make the lockout self-perpetuating.
      this.attempts.recordFailure(this.resolveIp(request));
      throw error;
    }
  }

  /**
   * Exchanges the product session a customer already has for the site session
   * this wedding's own gate would have issued — so signing in once is enough
   * to reach the site setup, instead of typing the same password again.
   *
   * No credential is checked here because none is submitted: the guard proves
   * who is asking, and AuthService proves they have a login on this wedding.
   * Not throttled with the code login either — a brute-forcer has nothing to
   * guess, and a real customer's browser calls this on every site page load.
   */
  @UseGuards(PlatformAuthGuard)
  @Post('site-session')
  siteSession(@TenantId() tenantId: string, @CurrentUser() user: PlatformPrincipal) {
    return this.authService.siteSession(tenantId, user);
  }
}
