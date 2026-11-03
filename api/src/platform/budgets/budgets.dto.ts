import { IsIn, IsInt, IsISO8601, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';
export class SaveBudgetDto {
  @IsInt() @Min(0) @Max(100000000000) total!: number;
  @IsInt() @Min(0) version!: number;
}
export class AddWeddingPaymentDto {
  @IsUUID() requestId!: string;
  @IsInt() @Min(1) @Max(100000000000) amount!: number;
  @IsIn(['payment','refund']) kind!: 'payment'|'refund';
  @IsISO8601({strict:true}) @Matches(/^\d{4}-\d{2}-\d{2}$/) paidOn!: string;
  @IsIn(['bank','cash','card','other']) method!: string;
  @IsString() @MaxLength(240) note!: string;
}
