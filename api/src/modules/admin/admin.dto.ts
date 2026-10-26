import { Matches, ArrayNotEmpty, IsArray, IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, Length, Min, ValidateIf } from 'class-validator';
import { PaymentType } from '../../common/enums';

export class ReorderDto {
  @IsArray() @ArrayNotEmpty() @IsString({ each: true }) ids!: string[];
}

export class AssignUploadsDto {
  @IsArray() @ArrayNotEmpty() @IsString({ each: true }) uploadIds!: string[];
  // Explicit `null` clears the event tag — how the admin panel undoes a
  // mis-assigned batch in one call. Anything else must be an event id string.
  @ValidateIf((_object: AssignUploadsDto, value: unknown) => value !== null) @IsString() eventId!: string | null;
}

export class UpdateWeddingDto {
  @IsOptional() @IsString()
  @Matches(/^(?:|\/uploads\/[A-Za-z0-9._-]+|https?:\/\/[^\s]+)$/, { message: 'Choose an uploaded logo or an HTTP image URL' })
  logoUrl?: string;
  @IsString() brideName!: string;
  @IsString() groomName!: string;
  @IsString() weddingDate!: string;
  @IsString() venueName!: string;
  @IsString() venueAddress!: string;
  @IsOptional() @IsString() venueUrl?: string;
  @IsOptional() @IsString() transportDescription?: string;
  // URLs are kept as plain strings (like EventDto) so an empty field doesn't
  // fail @IsUrl validation and reject the whole save.
  @IsOptional() @IsString() mapUrl?: string;
  @IsOptional() @IsString() streamUrl?: string;
  @IsOptional() @IsString() giftUrl?: string;
  @IsOptional() @IsString() liveTitle?: string;
  @IsOptional() @IsBoolean() liveIsActive?: boolean;
  // Home hero section content.
  @IsOptional() @IsString() heroEyebrow?: string;
  @IsOptional() @IsString() heroTagline?: string;
  @IsOptional() @IsString() heroCtaLabel?: string;
  @IsOptional() @IsString() heroBackgroundUrl?: string;
  @IsOptional() @IsString() heroPhotoUrl?: string;
  @IsOptional() @IsString() memoriesCoverUrl?: string;
}

export class EventDto {
  @IsString() title!: string;
  @IsString() eventDate!: string;
  @IsString() eventTime!: string;
  @IsString() venue!: string;
  @IsString() description!: string;
  @IsInt() @Min(0) sortOrder = 0;
  @IsOptional() @IsString() streamUrl?: string;
  @IsOptional() @IsString() recordingUrl?: string;
  @IsOptional() @IsBoolean() isLive?: boolean;
}

export class FamilyDto {
  @IsString() name!: string;
  @IsString() relation!: string;
  @IsString() side!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() imageUrl?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) images?: string[];
  @IsOptional() @IsBoolean() showRelation?: boolean;
  @IsInt() @Min(0) sortOrder = 0;
}

export class GalleryDto {
  @IsString() title!: string;
  @IsString() caption!: string;
  @IsString() mediaUrl!: string;
  @IsIn(['photo', 'video']) mediaType!: string;
  // Tags this gallery photo to a wedding event so it also shows in that
  // event's chapter on the memories album page.
  @IsOptional() @IsString() eventId?: string;
  @IsOptional() @IsInt() width?: number;
  @IsOptional() @IsInt() height?: number;
  @IsOptional() @IsString() blurhash?: string;
}

export class FaqDto {
  @IsString() keyword!: string;
  @IsString() answer!: string;
}

export class PaymentDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() logoUrl?: string;
  @IsString() @Length(1, 8) currency!: string;
  @IsEnum(PaymentType) type!: PaymentType;
  @IsOptional() @IsString() link?: string;
  @IsOptional() @IsString() qrUrl?: string;
  @IsOptional() @IsString() accountDetails?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsInt() @Min(0) sortOrder = 0;
}

export class CarouselDto {
  @IsString() imageUrl!: string;
  @IsOptional() @IsString() caption?: string;
  @IsInt() @Min(0) sortOrder = 0;
}

export class NoteDto {
  @IsOptional() @IsString() title?: string;
  @IsString() content!: string;
  @IsOptional() @IsString() createdBy?: string;
}

export class UpdateNoteDto {
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsString() content?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}

