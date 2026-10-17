import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';

/**
 * What the platform super-admin may change about a package. The `key` is
 * deliberately absent: which features a package unlocks is code (PLAN_FEATURES),
 * not data, so it can never be edited into an inconsistent state from the UI.
 */
export class UpdatePlanDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(Number.MAX_SAFE_INTEGER) storageLimitBytes?: number | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(Number.MAX_SAFE_INTEGER) trialStorageLimitBytes?: number | null;
  @IsOptional() @IsString() @Length(1, 80) name?: string;
  @IsOptional() @IsString() @Length(0, 160) tagline?: string;
  @IsOptional() @IsString() @Length(0, 2000) description?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(12) @IsString({ each: true }) @Length(1, 160, { each: true }) highlights?: string[];
  /** All prices are minor units (cents). 0 disables that billing option. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10_000_000) priceMonthly?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10_000_000) priceYearly?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10_000_000) priceLifetime?: number;
  @IsOptional() @IsString() @Length(3, 8) currency?: string;
  @IsOptional() @IsBoolean() featured?: boolean;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(999) sortOrder?: number;
}
