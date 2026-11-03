import { IsDateString, IsEmail, IsIn, IsOptional, IsString, IsUUID, Length } from 'class-validator';
export class CreateMeetingDto {
  @IsUUID() requestId!: string;
  @IsEmail() @Length(3,160) email!: string;
  @IsOptional() @IsString() @Length(1,160) title?: string;
  @IsDateString() startsAt!: string;
  @IsString() @Length(1,80) timeZone!: string;
  @IsIn(['en','lv']) language!: 'en' | 'lv';
}
