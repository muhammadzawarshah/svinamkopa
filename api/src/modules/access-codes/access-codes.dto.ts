import { ArrayUnique, IsArray, IsBoolean, IsEnum, IsIn, IsOptional, IsString, Length, Matches } from 'class-validator';
import { ADMIN_SECTIONS, UserRole } from '../../common/enums';

/** Roles the couple is allowed to hand out from the "Create login" page.
 *  Super-admin (couple) logins are seeded, not created here. */
const CREATABLE_ROLES = [UserRole.Guest, UserRole.Organizer];

export class CreateAccessCodeDto {
  @IsString() @Length(1, 64) label!: string;
  @Matches(/^\d{4}$/, { message: 'Code must be exactly 4 digits' }) code!: string;
  @IsEnum(UserRole) @IsIn(CREATABLE_ROLES, { message: 'Unsupported role' }) role!: UserRole;
  /** Guest only: whether they are attending (sees the upload-memories form). */
  @IsOptional() @IsBoolean() attending?: boolean;
  /** Organiser only: an optional job title, e.g. "Photographer". */
  @IsOptional() @IsString() @Length(0, 64) designation?: string;
  /** Organiser only: the admin sections this login may manage. */
  @IsOptional() @IsArray() @ArrayUnique() @IsIn(ADMIN_SECTIONS, { each: true, message: 'Unknown section' }) permissions?: string[];
}

export class UpdateAccessCodeDto {
  @IsOptional() @IsString() @Length(1, 64) label?: string;
  @IsOptional() @Matches(/^\d{4}$/, { message: 'Code must be exactly 4 digits' }) code?: string;
  @IsOptional() @IsEnum(UserRole) @IsIn(CREATABLE_ROLES, { message: 'Unsupported role' }) role?: UserRole;
  @IsOptional() @IsBoolean() attending?: boolean;
  @IsOptional() @IsString() @Length(0, 64) designation?: string;
  @IsOptional() @IsArray() @ArrayUnique() @IsIn(ADMIN_SECTIONS, { each: true, message: 'Unknown section' }) permissions?: string[];
  @IsOptional() @IsBoolean() active?: boolean;
}
