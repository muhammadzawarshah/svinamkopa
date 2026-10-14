import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';
export class CreateUploadDto { @IsString() guestName!: string; @IsString() caption!: string; @IsString() fileName!: string; @IsIn(['photo', 'video']) mediaType!: string; @IsOptional() @IsString() fileUrl?: string; @IsInt() @Min(0) fileSizeBytes = 0; }
export class ModerateUploadDto { @IsIn(['approved', 'rejected']) status!: 'approved' | 'rejected'; @IsString() moderatedBy!: string; }
