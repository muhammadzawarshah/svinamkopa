import { IsEmail, IsInt, IsOptional, IsString, Length, IsIn, IsNumberString } from 'class-validator';
export class MailboxDto {
  @IsEmail() email!: string;
  @IsString() @Length(1, 100) name!: string;
  @IsString() @Length(3, 253) imapHost!: string;
  @IsInt() @IsIn([993]) imapPort!: number;
  @IsString() @Length(3, 253) smtpHost!: string;
  @IsInt() @IsIn([465, 587]) smtpPort!: number;
  @IsOptional() @IsString() @Length(1, 320) username?: string;
  @IsOptional() @IsString() @Length(1, 1024) password?: string;
}
export class SendDto {
  @IsEmail() to!: string;
  @IsOptional() @IsEmail() cc?: string;
  @IsOptional() @IsEmail() bcc?: string;
  @IsString() @Length(1, 300) subject!: string;
  @IsString() @Length(1, 200000) text!: string;
  @IsOptional() @IsString() @Length(1, 998) inReplyTo?: string;
  @IsOptional() @IsString() @Length(1, 2000) references?: string;
  @IsOptional() @IsNumberString({ no_symbols: true }) @Length(1, 12) forwardUid?: string;
  @IsOptional() @IsString() @Length(1, 500) forwardFolder?: string;
  @IsOptional() @IsNumberString({ no_symbols: true }) @Length(1, 20) forwardValidity?: string;
}
export class MessageActionDto {
  @IsIn(['read', 'unread', 'star', 'unstar', 'move', 'trash', 'delete']) action!: string;
  @IsOptional() @IsString() @Length(1, 500) destination?: string;
}
