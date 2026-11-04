import { IsEmail, IsEnum, IsOptional, IsString, Length, Matches } from 'class-validator';
import { AccountType } from '../platform.enums';

export class SignupDto {
  @IsString() @Length(2, 120) fullName!: string;
  @IsOptional() @IsString() @Length(7, 25) contactNumber?: string;
  @IsEmail({}, { message: 'Enter a valid email address' }) @Length(3, 160) email!: string;
  /**
   * Eight characters with at least one letter and one digit. Long enough to
   * survive a wordlist, short enough that people actually complete signup.
   */
  @IsString()
  @Length(8, 128, { message: 'Password must be at least 8 characters' })
  @Matches(/(?=.*[A-Za-z])(?=.*\d)/, { message: 'Password must contain a letter and a number' })
  password!: string;
  /** Workspace name, e.g. "Aija & Abhi". Defaults to the person's own name. */
  @IsOptional() @IsString() @Length(2, 120) workspaceName?: string;
  /**
   * Which kind of account to create. Absent means a couple, so the original
   * signup form and any older client keep working exactly as before.
   */
  @IsOptional() @IsEnum(AccountType) accountType?: AccountType;
  /** Organiser signups only: the business name. Defaults to the person's own. */
  @IsOptional() @IsString() @Length(2, 120) organizationName?: string;
}

export class LoginDto {
  @IsEmail({}, { message: 'Enter a valid email address' }) email!: string;
  @IsString() @Length(1, 128) password!: string;
}

export class ChangePasswordDto {
  @IsString() @Length(1, 128) currentPassword!: string;
  @IsString()
  @Length(8, 128, { message: 'Password must be at least 8 characters' })
  @Matches(/(?=.*[A-Za-z])(?=.*\d)/, { message: 'Password must contain a letter and a number' })
  newPassword!: string;
}

export class DeleteAccountDto {
  @IsString() @Length(1, 128) password!: string;
}

export class ForgotPasswordDto {
  @IsEmail({}, { message: 'Enter a valid email address' }) @Length(3, 160) email!: string;
}

export class ResetPasswordDto {
  @IsString()
  @Length(8, 128, { message: 'Password must be at least 8 characters' })
  @Matches(/(?=.*[A-Za-z])(?=.*\d)/, { message: 'Password must contain a letter and a number' })
  password!: string;
}

/** The second step of sign-up, sign-in and reset: the challenge and the emailed code. */
export class VerifyCodeDto {
  @IsString() @Length(20, 100) challenge!: string;
  @Matches(/^\d{6}$/, { message: 'Enter the 6-digit code from the email' }) code!: string;
}

export class ResendCodeDto {
  @IsString() @Length(20, 100) challenge!: string;
}

export class ResetWithCodeDto extends VerifyCodeDto {
  @IsString()
  @Length(8, 128, { message: 'Password must be at least 8 characters' })
  @Matches(/(?=.*[A-Za-z])(?=.*\d)/, { message: 'Password must contain a letter and a number' })
  password!: string;
}
