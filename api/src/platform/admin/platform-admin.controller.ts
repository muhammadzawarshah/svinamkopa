import { Body, Controller, Delete, Get, Header, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AccountsAccess, PlatformAccountsGuard } from '../auth/platform-business.guard';
import { BillingCycle, PaymentStatus } from '../platform.enums';
import { AdjustOrganizerCreditsDto, GrantAccountPlanDto, PartnerDiscountSettingsDto, SetAccountStatusDto, SetCommissionDto, SetCoupleDiscountDto } from './platform-admin.dto';
import { PartnerDiscountsService } from '../partners/partner-discounts.service';
import { OrganizerPackagesService } from '../partners/organizer-packages.service';
import { NotFoundException } from '@nestjs/common';
import { PlatformAdminService } from './platform-admin.service';
import { PartnerCreditsService } from '../partners/partner-credits.service';
import { CurrentUser, type PlatformPrincipal } from '../auth/platform-user.decorator';

/**
 * The platform owner's dashboard. Every route here reads or changes other
 * people's accounts, so the guard is applied at controller level rather than
 * per handler — a new endpoint is protected by default instead of by memory.
 */
/** Query strings arrive as text; anything unparseable falls back to a default. */
function toInt(value?: string): number | undefined {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

@Controller('platform/admin')
@UseGuards(PlatformAccountsGuard)
export class PlatformAdminController {
  constructor(private readonly admin: PlatformAdminService, private readonly credits: PartnerCreditsService,
    private readonly discounts: PartnerDiscountsService, private readonly organizerPackages: OrganizerPackagesService) {}

  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  @Get('accounts')
  @AccountsAccess()
  accounts(
    @Query('search') search?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.admin.listAccounts(search, toInt(limit), toInt(offset));
  }

  @Get('accounts/:id')
  @AccountsAccess()
  account(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.accountDetail(id);
  }

  @Patch('accounts/:id/status')
  @AccountsAccess()
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SetAccountStatusDto) {
    return this.admin.setAccountStatus(id, dto.status);
  }

  @Post('accounts/:id/grant')
  @AccountsAccess()
  grant(@Param('id', ParseUUIDPipe) id: string, @Body() dto: GrantAccountPlanDto) {
    return this.admin.grantPlan(id, dto.planKey, dto.billingCycle ?? BillingCycle.Yearly);
  }

  @Delete('accounts/:id')
  @AccountsAccess()
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.deleteAccount(id);
  }

  @Get('organizations')
  organizations(
    @Query('search') search?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.admin.listOrganizations(search, toInt(limit), toInt(offset));
  }

  @Get('organizations/:id')
  async organization(@Param('id', ParseUUIDPipe) id: string) {
    const detail = await this.admin.organizationDetail(id);
    if (!detail) throw new NotFoundException('Organiser account not found');
    const [discounts, subscription] = await Promise.all([
      this.discounts.organizationSummary(id),
      this.organizerPackages.subscription(id),
    ]);
    return { ...detail, discounts, subscription };
  }

  /** Suspending takes every wedding this organiser runs offline with them. */
  @Patch('organizations/:id/status')
  setOrganizationStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SetAccountStatusDto) {
    return this.admin.setOrganizationStatus(id, dto.status);
  }

  /**
   * What this organiser earns on every package they buy for a client. Only
   * ever applies to sales made after it is set — see PaymentEntity.
   */
  @Patch('organizations/:id/commission')
  setOrganizationCommission(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SetCommissionDto) {
    return this.admin.setOrganizationCommission(id, dto.commissionPercent);
  }

  /** Organiser tier discounts and the default couple discount. */
  @Get('partner-discounts')
  partnerDiscounts() { return this.discounts.settings(); }

  @Patch('partner-discounts')
  updatePartnerDiscounts(@Body() dto: PartnerDiscountSettingsDto) { return this.discounts.updateSettings(dto); }

  /** Couple discount for weddings this organiser created. */
  @Patch('organizations/:id/couple-discount')
  setCoupleDiscount(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SetCoupleDiscountDto) {
    return this.discounts.setOrganizationCoupleDiscount(id, dto.percent ?? null);
  }

  /** End an organiser's monthly plan immediately. */
  @Post('organizations/:id/subscription/cancel')
  cancelOrganizerSubscription(@Param('id', ParseUUIDPipe) id: string) {
    return this.organizerPackages.adminCancel(id);
  }

  @Get('organizations/:id/credits')
  organizationCredits(@Param('id', ParseUUIDPipe) id: string) {
    return this.credits.summary(id, true);
  }

  @Post('organizations/:id/credits/adjust')
  adjustOrganizationCredits(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: PlatformPrincipal, @Body() dto: AdjustOrganizerCreditsDto) {
    return this.credits.adjustByAdmin(id, user.id, dto);
  }

  @Get('logins')
  logins(
    @Query('failures') failures?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.admin.listLogins({
      onlyFailures: failures === 'true',
      search,
      limit: toInt(limit),
      offset: toInt(offset),
    });
  }

  @Get('payments')
  payments(
    @Query('status') status?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const known = Object.values(PaymentStatus) as string[];
    return this.admin.listPayments(
      known.includes(status ?? '') ? (status as PaymentStatus) : undefined,
      toInt(limit),
      toInt(offset),
    );
  }

  /**
   * The same lists as a spreadsheet. Text, not JSON — the browser saves it
   * straight to a file from the Content-Disposition below.
   */
  @Get('export/:kind')
  @AccountsAccess()
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportCsv(@Param('kind') kind: string) {
    const kinds = ['accounts', 'organizations', 'payments', 'logins'] as const;
    type Kind = (typeof kinds)[number];
    if (!kinds.includes(kind as Kind)) throw new NotFoundException('Nothing to export by that name');
    return this.admin.exportCsv(kind as Kind);
  }
}
