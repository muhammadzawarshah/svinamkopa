import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsOptional, IsString, MaxLength, MinLength, ValidateNested } from 'class-validator';

export class AssistantMessageDto {
  @IsIn(['user', 'assistant']) role!: 'user' | 'assistant';
  @IsString() @MinLength(1) @MaxLength(2000) content!: string;
}

export class AssistantChatDto {
  /** The conversation so far, oldest first; the last entry is the visitor's new message. */
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => AssistantMessageDto)
  messages!: AssistantMessageDto[];
  @IsOptional() @IsIn(['en', 'lv']) lang?: 'en' | 'lv';
  /** Where the widget is open: the public site or a signed-in dashboard. */
  @IsOptional() @IsIn(['public', 'dashboard']) area?: 'public' | 'dashboard';
}
