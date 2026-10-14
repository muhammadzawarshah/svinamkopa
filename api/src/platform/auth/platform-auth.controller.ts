import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  ResetPasswordDto,
  SignupDto,
} from './platform-auth.dto';
import { PlatformAuthGuard } from './platform-auth.guard';
import { PlatformAuthService } from './platform-auth.service';
import { CurrentUser, type PlatformPrincipal } from './platform-user.decorator';

@Controller('platform/auth')
export class PlatformAuthController {
  constructor(private readonly auth: PlatformAuthService,
    private readonly config: ConfigService,
  ) {}

  /** Same IP resolution as the wedding-side controllers, for consistent logs. */
  private context(request: Request) {
    const forwarded = request.headers['x-forwarded-for'];
    const forwardedIp = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0]?.trim();
    return {
      ip: forwardedIp || request.ip || request.socket.remoteAddress || 'unknown',
      userAgent: request.headers['user-agent'],
    };
  }

  // Signup provisions a workspace and a trial, so it is worth rate-limiting
  // even though it is not a credential check: without this one script can
  // create thousands of workspaces.
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @Post('signup')
  signup(@Body() dto: SignupDto, @Req() request: Request) {
    return this.auth.signup(dto, this.context(request));
  }

  /**
   * Asks for a reset link. Rate-limited hard: this endpoint sends email on
   * behalf of anyone who can type an address, so it is the one worth abusing.
   */
  @Throttle({ default: { limit: 5, ttl: 900_000 } })
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(
      dto.email,
      this.config.get<string>('APP_URL') ?? 'http://localhost:3000',
    );
  }

  /** Whether a link is still good, so the page can say so before asking for a
   *  password the visitor will not get to use. */
  @Throttle({ default: { limit: 20, ttl: 900_000 } })
  @Get('reset-password/:token')
  checkReset(@Param('token') token: string) {
    return this.auth.checkResetToken(token);
  }

  @Throttle({ default: { limit: 10, ttl: 900_000 } })
  @Post('reset-password/:token')
  resetPassword(@Param('token') token: string, @Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(token, dto.password);
  }

  @Throttle({ default: { limit: 10, ttl: 900_000 } })
  @Post('login')
  login(@Body() dto: LoginDto, @Req() request: Request) {
    return this.auth.login(dto, this.context(request));
  }

  /** The dashboard's bootstrap call: account, workspace, plan, guest code. */
  @UseGuards(PlatformAuthGuard)
  @Get('me')
  me(@CurrentUser() user: PlatformPrincipal) {
    return this.auth.me(user.id);
  }

  @UseGuards(PlatformAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 900_000 } })
  @Post('change-password')
  changePassword(@CurrentUser() user: PlatformPrincipal, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(user.id, dto);
  }
}
