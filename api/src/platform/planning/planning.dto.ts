import { IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';
import { PLANNING_KINDS, type PlanningKind } from './planning.fields';
export class SavePlanningDto {
  @IsIn(PLANNING_KINDS) kind!: PlanningKind;
  @IsOptional() @IsUUID() tenantId?: string;
  @IsObject() data!: Record<string, unknown>;
  @IsOptional() @IsBoolean() shared?: boolean;
  @IsOptional() @IsInt() @Min(1) version?: number;
}
export class RespondPlanningDto {
  @IsIn(['complete','approve','reject','accept']) action!: 'complete'|'approve'|'reject'|'accept';
  @IsInt() @Min(1) version!: number;
  @IsOptional() @IsString() @Length(1,160) name?: string;
  @IsOptional() @IsString() @Length(0,4000) comment?: string;
}
export class FilePlanningDto {
  @IsUUID() tenantId!: string;
  @IsString() @Length(1,160) title!: string;
  @IsOptional() @IsString() @Length(0,4000) description?: string;
  @IsOptional() @IsIn(['true','false']) shared?: string;
}
export class ImportGuestsDto {
  @IsUUID() tenantId!: string;
  @IsString() @Length(1,1000000) csv!: string;
}
