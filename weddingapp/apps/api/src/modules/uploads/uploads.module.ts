import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GuestUploadEntity } from '../../database/entities';
import { UploadsController } from './uploads.controller';
import { UploadsService } from './uploads.service';
@Module({ imports: [TypeOrmModule.forFeature([GuestUploadEntity])], controllers: [UploadsController], providers: [UploadsService], exports: [UploadsService] })
export class UploadsModule {}
