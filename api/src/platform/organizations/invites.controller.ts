import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AcceptInviteDto } from './organizations.dto';
import { OrganizationsService } from './organizations.service';

/**
 * The couple's way in. Unauthenticated by design — the whole point is that the
 * recipient has no account yet — so the token in the URL is the credential,
 * and both routes are rate-limited to keep it from being guessed at scale.
 */
@Controller('platform/invites')
export class InvitesController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Throttle({ default: { limit: 20, ttl: 900_000 } })
  @Get(':token')
  preview(@Param('token') token: string) {
    return this.organizations.previewInvite(token);
  }

  @Throttle({ default: { limit: 10, ttl: 900_000 } })
  @Post(':token/accept')
  accept(@Param('token') token: string, @Body() dto: AcceptInviteDto) {
    return this.organizations.acceptInvite(token, dto);
  }
}
