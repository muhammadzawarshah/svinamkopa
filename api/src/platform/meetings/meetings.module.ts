import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlatformUserEntity } from '../entities';
import { MeetingsController } from './meetings.controller';
import { MeetingsService } from './meetings.service';
@Module({imports:[TypeOrmModule.forFeature([PlatformUserEntity]),JwtModule.registerAsync({inject:[ConfigService],useFactory:(config:ConfigService)=>({secret:config.get('JWT_SECRET','dev-secret')})})],controllers:[MeetingsController],providers:[MeetingsService]})
export class MeetingsModule {}
