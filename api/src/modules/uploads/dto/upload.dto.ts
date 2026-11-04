import { IsIn, IsInt, IsOptional, IsString, IsUUID, Length, MaxLength, Min, MinLength } from 'class-validator';
// `caption` and `eventId` are optional — untagged uploads remain visible in
// the all-memories feed. When eventId is supplied it must still be a UUID, and
// UploadsService verifies that the referenced event exists.
export class CreateUploadDto { @IsString() guestName!: string; @IsOptional() @IsString() caption = ''; @IsString() fileName!: string; @IsIn(['photo', 'video']) mediaType!: string; @IsOptional() @IsIn(['post', 'story']) contentType: 'post' | 'story' = 'post'; @IsOptional() @IsString() fileUrl?: string; @IsOptional() @IsString() voiceNoteUrl?: string; @IsInt() @Min(0) fileSizeBytes = 0; @IsOptional() @IsUUID() postId?: string; @IsOptional() @IsUUID() eventId?: string; @IsOptional() @IsInt() width?: number; @IsOptional() @IsInt() height?: number; @IsOptional() @IsString() blurhash?: string; }
export class ReactDto { @IsString() @Length(1, 16) emoji!: string; @IsString() @Length(8, 64) reactorId!: string; }
/** A guest flagging a post or one of its comments for the couple to review. */
export class ReportContentDto {
  @IsString() @MinLength(2) @MaxLength(300) reason!: string;
  @IsOptional() @IsUUID() commentId?: string;
  @IsOptional() @IsString() @MaxLength(80) reporterName?: string;
}

export class CreateCommentDto {
  @IsString() @MinLength(2) @MaxLength(80) guestName!: string;
  @IsString() @MinLength(1) @MaxLength(600) body!: string;
  @IsString() @Length(8, 64) reactorId!: string;
}
