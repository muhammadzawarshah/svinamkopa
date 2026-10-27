import { Transform } from 'class-transformer';
import { IsISO8601, IsOptional, IsString, IsUUID, Length, Matches } from 'class-validator';

export class SendTeamMessageDto {
  @IsString()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @Length(1, 4000, { message: 'Write a message of up to 4,000 characters' })
  body!: string;
  @IsUUID('4') clientMessageId!: string;
}
export class CreateTeamTaskDto {
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/, { message: 'Choose a deadline with a date, time and time zone' })
  @Length(20, 35)
  dueAt!: string;
  @IsUUID('4') tenantId!: string;
  @IsString()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @Length(1, 500)
  title!: string;
  @IsUUID('4') clientTaskId!: string;
}
export class TeamMessagePageDto {
  @IsOptional() @IsUUID() before?: string;
}
export class ReadTeamMessagesDto {
  @IsUUID() throughId!: string;
}
