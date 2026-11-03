import { IsEnum, IsNumber, IsOptional, Max, Min, IsInt, IsString, MaxLength, MinLength, IsUUID, NotEquals } from 'class-validator';
import { BillingCycle, PlanKey, TenantStatus } from '../platform.enums';

export class SetAccountStatusDto {
  @IsEnum(TenantStatus, { message: 'Status must be active or suspended' }) status!: TenantStatus;
}

export class GrantAccountPlanDto {
  @IsEnum(PlanKey, { message: 'Unknown package' }) planKey!: PlanKey;
  @IsOptional() @IsEnum(BillingCycle) billingCycle?: BillingCycle;
}

export class SetCommissionDto {
  /**
   * Percent of each package sale this organiser earns, as the super-admin
   * types it: 15 or 12.5. Stored as basis points, so two decimals is as fine
   * as it goes and anything beyond that is rounded away rather than silently
   * kept at a precision the column cannot hold.
   */
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Use a percentage like 15 or 12.5' })
  @Min(0, { message: 'Commission cannot be negative' })
  @Max(100, { message: 'Commission cannot be more than 100%' })
  commissionPercent!: number;
}

export class AdjustOrganizerCreditsDto {
  @IsInt() @Min(-1000000) @Max(1000000) @NotEquals(0) amount!: number;
  @IsInt() expectedBalance!: number;
  @IsUUID() requestId!: string;
  @IsString() @MinLength(1) @MaxLength(240) note!: string;
}
