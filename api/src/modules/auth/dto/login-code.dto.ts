import { IsString, Length } from 'class-validator';
// Carries either a guest's 4-digit code or an admin's password — same field,
// same request shape, so the existing single-input login form needs no wire
// changes. Length is bounded loosely; the exact-match lookup for guests and
// the bcrypt compare for admins are what actually enforce correctness.
export class LoginCodeDto {
  @IsString()
  @Length(4, 200)
  code!: string;
}
