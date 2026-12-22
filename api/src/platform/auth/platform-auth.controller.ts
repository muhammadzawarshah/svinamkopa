import { Body, Controller, Delete, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import {
  ChangePasswordDto,
  DeleteAccountDto,
  ForgotPasswordDto,
  LoginDto,
  ResendCodeDto,
  ResetPasswordDto,
  ResetWithCodeDto,
  SignupDto,
  VerifyCodeDto,
} from './platform-auth.dto';
import { PlatformAuthGuard } from './platform-auth.guard';
import { PlatformAuthService } from './platform-auth.service';
import { CurrentUser, type PlatformPrincipal } from './platform-user.decorator';

@Controller('platform/auth')
export class PlatformAuthController {
  constructor(private readonly auth: PlatformAuthService) {}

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
   * Asks for a reset code. Rate-limited hard: this endpoint sends email on
   * behalf of anyone who can type an address, so it is the one worth abusing.
   */
  @Throttle({ default: { limit: 5, ttl: 900_000 } })
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto.email);
  }

  /** The emailed code plus a new password: sets it and signs in. */
  @Throttle({ default: { limit: 10, ttl: 900_000 } })
  @Post('reset-password-code')
  resetPasswordWithCode(@Body() dto: ResetWithCodeDto, @Req() request: Request) {
    return this.auth.resetPasswordWithCode(dto.challenge, dto.code, dto.password, this.context(request));
  }

  /** The second step of sign-up and sign-in. Each code also locks after five wrong tries. */
  @Throttle({ default: { limit: 15, ttl: 900_000 } })
  @Post('verify-code')
  verifyCode(@Body() dto: VerifyCodeDto, @Req() request: Request) {
    return this.auth.verifyCode(dto.challenge, dto.code, this.context(request));
  }

  /** Another copy of the code, at most once a minute per challenge. */
  @Throttle({ default: { limit: 5, ttl: 900_000 } })
  @Post('resend-code')
  resendCode(@Body() dto: ResendCodeDto) {
    return this.auth.resendCode(dto.challenge);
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

  /** Marks the first-visit free-trial welcome dialog as acknowledged for this account. */
  @UseGuards(PlatformAuthGuard)
  @Post('trial-welcome-seen')
  trialWelcomeSeen(@CurrentUser() user: PlatformPrincipal) {
    return this.auth.markTrialWelcomeSeen(user.id);
  }

  @UseGuards(PlatformAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 900_000 } })
  @Post('change-password')
  changePassword(@CurrentUser() user: PlatformPrincipal, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(user.id, dto);
  }

  /** Self-service account deletion; the password confirms it is really them. */
  @UseGuards(PlatformAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 900_000 } })
  @Delete('me')
  deleteMe(@CurrentUser() user: PlatformPrincipal, @Body() dto: DeleteAccountDto) {
    return this.auth.deleteOwnAccount(user.id, dto);
  }
}
