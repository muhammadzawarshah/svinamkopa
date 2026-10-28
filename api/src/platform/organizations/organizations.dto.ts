import { StaffJobRole } from './staff-job-role';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';
import { ADMIN_SECTIONS } from '../../common/enums';
import { TenantMemberRole } from '../platform.enums';

export class UpdateOrganizationDto {
  @IsOptional() @IsString() @Length(2, 120) name?: string;
  @IsOptional() @IsEmail() @Length(3, 160) billingEmail?: string;
}

/**
 * Everything the organiser knows about a wedding at the moment they create it.
 * Only the couple's names are required — the rest of the site is filled in
 * afterwards in the wedding dashboard, and demanding it all up front would
 * stall the organiser at the one screen they cannot skip.
 */
export class CreateWeddingDto {
  @IsString() @Length(1, 60) brideName!: string;
  @IsString() @Length(1, 60) groomName!: string;
  /** Shown on the site and used for its web address. Defaults to "A & B". */
  @IsOptional() @IsString() @Length(2, 120) displayName?: string;
  @IsOptional() @IsISO8601({}, { message: 'Enter the wedding date as YYYY-MM-DD' }) weddingDate?: string;
  @IsOptional() @IsString() @Length(1, 160) venueName?: string;
  @IsOptional() @IsString() @Length(1, 240) venueAddress?: string;
  /** The couple's email, pre-filled into their invitation later. */
  @IsOptional() @IsEmail() @Length(3, 160) clientEmail?: string;
}

export class UpdateWeddingDto {
  @IsOptional() @IsString() @Length(2, 120) name?: string;
  @IsOptional() @IsISO8601() weddingDate?: string;
  @IsOptional() @IsEmail() @Length(3, 160) clientEmail?: string;
}

/**
 * What the organiser is handing over. `full` gives the couple the same site
 * dashboard the organiser has; `sections` grants only the panels listed; and
 * `view` grants none, which the site's AdminGuard reads as read-only.
 */
export class ClientAccessDto {
  @IsIn(['full', 'sections', 'view']) level!: 'full' | 'sections' | 'view';
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(ADMIN_SECTIONS.length)
  @IsIn(ADMIN_SECTIONS as unknown as string[], { each: true })
  sections?: string[];
}

export class InviteClientDto {
  @IsEmail({}, { message: 'Enter a valid email address' }) @Length(3, 160) email!: string;
  @IsOptional() @IsString() @Length(2, 120) fullName?: string;
  @IsOptional() @IsEnum(TenantMemberRole) role?: TenantMemberRole;
  @IsOptional() @ValidateNested() @Type(() => ClientAccessDto) access?: ClientAccessDto;
  /** Whether the invitation link should be returned for the organiser to send
   *  themselves, rather than only emailed. */
  @IsOptional() @IsBoolean() returnLink?: boolean;
}

export class UpdateStaffJobRoleDto {
  @IsString({ message: 'Choose a valid team role' })
  @Length(2, 80, { message: 'Enter a role of 2 to 80 characters' })
  jobRole!: string;

  @IsOptional()
  @IsString()
  @Length(2, 80, { message: 'Enter a custom role of 2 to 80 characters' })
  customJobRole?: string;
}

export class InviteStaffDto {
  @IsOptional()
  @IsString({ message: 'Choose a valid team role' })
  @Length(2, 80, { message: 'Enter a role of 2 to 80 characters' })
  jobRole?: string;

  @IsOptional()
  @IsString()
  @Length(2, 80, { message: 'Enter a custom role of 2 to 80 characters' })
  customJobRole?: string;

  @IsEmail({}, { message: 'Enter a valid email address' }) @Length(3, 160) email!: string;
  @IsOptional() @IsString() @Length(2, 120) fullName?: string;
}

export class AcceptInviteDto {
  @IsString() @Length(2, 120) fullName!: string;
  @IsString()
  @Length(8, 128, { message: 'Password must be at least 8 characters' })
  @Matches(/(?=.*[A-Za-z])(?=.*\d)/, { message: 'Password must contain a letter and a number' })
  password!: string;
}
