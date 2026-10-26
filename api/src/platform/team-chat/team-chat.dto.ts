import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUUID, Length } from 'class-validator';

export class SendTeamMessageDto {
  @IsString()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @Length(1, 4000, { message: 'Write a message of up to 4,000 characters' })
  body!: string;
  @IsUUID('4') clientMessageId!: string;
}
export class CreateTeamTaskDto {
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
