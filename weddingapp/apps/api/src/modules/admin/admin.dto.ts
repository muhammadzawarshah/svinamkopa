import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUrl, Min } from 'class-validator';

export class UpdateWeddingDto {
  @IsString() brideName!: string;
  @IsString() groomName!: string;
  @IsString() weddingDate!: string;
  @IsString() venueName!: string;
  @IsString() venueAddress!: string;
  @IsOptional() @IsUrl({ require_tld: false }) mapUrl?: string;
  @IsOptional() @IsUrl({ require_tld: false }) streamUrl?: string;
  @IsOptional() @IsUrl({ require_tld: false }) giftUrl?: string;
  @IsOptional() @IsString() liveTitle?: string;
  @IsOptional() @IsBoolean() liveIsActive?: boolean;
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
  @IsOptional() @IsString() imageUrl?: string;
  @IsInt() @Min(0) sortOrder = 0;
}

export class GalleryDto {
  @IsString() title!: string;
  @IsString() caption!: string;
  @IsString() mediaUrl!: string;
  @IsIn(['photo', 'video']) mediaType!: string;
}

export class FaqDto {
  @IsString() keyword!: string;
  @IsString() answer!: string;
}

export class CarouselDto {
  @IsString() imageUrl!: string;
  @IsOptional() @IsString() caption?: string;
  @IsInt() @Min(0) sortOrder = 0;
}
