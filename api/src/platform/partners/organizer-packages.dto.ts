import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';

export class UpdateOrganizerPackageDto {
  @IsOptional() @IsString() @Length(1, 80) name?: string;
  @IsOptional() @IsString() @Length(0, 160) tagline?: string;
  @IsOptional() @IsInt() @Min(1) @Max(100000) credits?: number;
  @IsOptional() @IsInt() @Min(50) @Max(100000000) price?: number | null;
  /** Price for a year, billed yearly; null hides the yearly option. */
  @IsOptional() @IsInt() @Min(50) @Max(1000000000) yearlyPrice?: number | null;
  @IsOptional() @IsString() @Length(3, 3) currency?: string;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsBoolean() featured?: boolean;
  /** Unlimited weddings while the plan is live (no credit per wedding). */
  @IsOptional() @IsBoolean() unlimited?: boolean;
  /** Share of the organiser's couples' payments taken off the next monthly fee. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) referralPercent?: number;
}
export class BuyOrganizerPackageDto {
  @IsUUID() packageId!: string;
  @IsOptional() @IsIn(['monthly', 'yearly']) cycle?: 'monthly' | 'yearly';
}
export class ConfirmOrganizerPurchaseDto {
  @IsUUID() purchaseId!: string;
}
