import { IsBoolean, IsInt, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';

export class UpdateOrganizerPackageDto {
  @IsOptional() @IsString() @Length(1, 80) name?: string;
  @IsOptional() @IsString() @Length(0, 160) tagline?: string;
  @IsOptional() @IsInt() @Min(1) @Max(100000) credits?: number;
  @IsOptional() @IsInt() @Min(50) @Max(100000000) price?: number | null;
  @IsOptional() @IsString() @Length(3, 3) currency?: string;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsBoolean() featured?: boolean;
}
export class BuyOrganizerPackageDto {
  @IsUUID() packageId!: string;
}
export class ConfirmOrganizerPurchaseDto {
  @IsUUID() purchaseId!: string;
}
