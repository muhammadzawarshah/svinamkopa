import { BadRequestException, UploadedFile, UseInterceptors, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { Throttle } from '@nestjs/throttler';
import { PlatformAuthGuard } from '../auth/platform-auth.guard';
import { CurrentUser, type PlatformPrincipal } from '../auth/platform-user.decorator';
import { TenantStatus } from '../platform.enums';
import {
  ClientAccessDto,
  CreateWeddingDto,
  InviteClientDto,
  InviteStaffDto,
  UpdateStaffJobRoleDto,
  UpdateOrganizationDto,
  UpdateWeddingDto,
} from './organizations.dto';
import { OrganizationsService } from './organizations.service';

/**
 * The wedding organiser's console: their business, the weddings they run for
 * clients, and the client accounts attached to each one.
 *
 * The guard is applied at controller level so a new endpoint here is protected
 * by default; which *weddings* a signed-in organiser may touch is then decided
 * per request by MembershipService, never by an id in the URL.
 */
@Controller('platform/org')
@UseGuards(PlatformAuthGuard)
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get()
  organization(@CurrentUser() user: PlatformPrincipal) {
    return this.organizations.requireOrganization(user);
  }

  @Get('partner')
  partner(@CurrentUser() user: PlatformPrincipal) {
    return this.organizations.partnerSummary(user);
  }

  @Post('logo')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('file', {
    storage: memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_request, file, callback) => {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.mimetype)) {
        return callback(new BadRequestException('Choose a PNG, JPEG or WebP logo'), false);
      }
      callback(null, true);
    },
  }))
  replaceLogo(@CurrentUser() user: PlatformPrincipal, @UploadedFile() file?: Express.Multer.File) {
    return this.organizations.replaceLogo(user, file);
  }

  @Delete('logo')
  resetLogo(@CurrentUser() user: PlatformPrincipal) {
    return this.organizations.resetLogo(user);
  }

  @Patch()
  update(@CurrentUser() user: PlatformPrincipal, @Body() dto: UpdateOrganizationDto) {
    return this.organizations.updateOrganization(user, dto);
  }

  /** The organiser's own team, and who is on which wedding. */
  @Get('staff')
  staff(@CurrentUser() user: PlatformPrincipal) {
    return this.organizations.listStaff(user);
  }

  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  @Post('staff')
  inviteStaff(@CurrentUser() user: PlatformPrincipal, @Body() dto: InviteStaffDto) {
    return this.organizations.inviteStaff(user, dto);
  }

  @Patch('staff/:userId/job-role')
  updateStaffJobRole(
    @CurrentUser() user: PlatformPrincipal,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: UpdateStaffJobRoleDto,
  ) {
    return this.organizations.updateStaffJobRole(user, userId, dto.jobRole, dto.customJobRole);
  }

  @Post('staff/:userId/weddings')
  assignStaffWeddings(
    @CurrentUser() user: PlatformPrincipal,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: { weddingIds?: string[]; weddingId?: string; action?: 'assign' | 'unassign' },
  ) {
    if (dto.weddingId && dto.action) {
      return this.organizations.assignStaffSingleWedding(user, userId, dto.weddingId, dto.action);
    }
    return this.organizations.assignStaffWeddings(user, userId, dto.weddingIds ?? []);
  }

  @Delete('staff/:userId/weddings/:weddingId')
  unassignStaffWedding(
    @CurrentUser() user: PlatformPrincipal,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Param('weddingId', ParseUUIDPipe) weddingId: string,
  ) {
    return this.organizations.assignStaffSingleWedding(user, userId, weddingId, 'unassign');
  }

  @Delete('staff/:userId')
  removeStaff(@CurrentUser() user: PlatformPrincipal, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.organizations.removeStaff(user, userId);
  }

  @Get('weddings')
  weddings(@CurrentUser() user: PlatformPrincipal) {
    return this.organizations.listWeddings(user);
  }

  // Each wedding provisions a workspace, a trial and several logins, so this
  // is worth a ceiling even though the caller is already authenticated.
  @Throttle({ default: { limit: 30, ttl: 3_600_000 } })
  @Post('weddings')
  createWedding(@CurrentUser() user: PlatformPrincipal, @Body() dto: CreateWeddingDto) {
    return this.organizations.createWedding(user, dto);
  }

  @Get('weddings/:id')
  wedding(@CurrentUser() user: PlatformPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.organizations.weddingDetail(user, id);
  }

  @Patch('weddings/:id')
  updateWedding(
    @CurrentUser() user: PlatformPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWeddingDto,
  ) {
    return this.organizations.updateWedding(user, id, dto);
  }

  /** Archive: the site goes dark, every photo and setting is kept. */
  @Post('weddings/:id/archive')
  archive(@CurrentUser() user: PlatformPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.organizations.setWeddingStatus(user, id, TenantStatus.Suspended);
  }

  @Post('weddings/:id/restore')
  restore(@CurrentUser() user: PlatformPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.organizations.setWeddingStatus(user, id, TenantStatus.Active);
  }

  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  @Post('weddings/:id/invite')
  invite(
    @CurrentUser() user: PlatformPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InviteClientDto,
  ) {
    return this.organizations.inviteClient(user, id, dto);
  }

  @Delete('weddings/:id/invites/:inviteId')
  revokeInvite(
    @CurrentUser() user: PlatformPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('inviteId', ParseUUIDPipe) inviteId: string,
  ) {
    return this.organizations.revokeInvite(user, id, inviteId);
  }

  /** What the couple may edit on their own site. */
  @Patch('weddings/:id/members/:userId')
  setMemberAccess(
    @CurrentUser() user: PlatformPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) memberUserId: string,
    @Body() dto: ClientAccessDto,
  ) {
    return this.organizations.setMemberAccess(user, id, memberUserId, dto);
  }

  @Delete('weddings/:id/members/:userId')
  removeMember(
    @CurrentUser() user: PlatformPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) memberUserId: string,
  ) {
    return this.organizations.removeMember(user, id, memberUserId);
  }
}
