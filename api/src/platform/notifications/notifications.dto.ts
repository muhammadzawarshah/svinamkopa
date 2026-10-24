import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import type { Audience } from './notifications.service';

export class RegisterDeviceDto {
  @IsString() @Length(10, 4096) token!: string;
  @IsIn(['ios', 'android', 'web']) platform!: 'ios' | 'android' | 'web';
}

export class RemoveDeviceDto {
  @IsString() @Length(10, 4096) token!: string;
}

export class BroadcastDto {
  @IsString() @Length(2, 80, { message: 'Title must be 2–80 characters' }) title!: string;
  @IsString() @Length(2, 500, { message: 'Message must be 2–500 characters' }) body!: string;
  @IsIn(['all', 'couples', 'organizers', 'email', 'wedding'], { message: 'Choose who receives it' }) audience!: Audience;
  /** The email address, or wedding id, for a targeted send. */
  @IsOptional() @IsString() @Length(1, 160) target?: string;
}
