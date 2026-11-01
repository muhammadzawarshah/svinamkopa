import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlatformUserEntity } from '../entities';
import { DeveloperController } from './developer.controller';
import { DeveloperService } from './developer.service';

@Module({
  imports: [TypeOrmModule.forFeature([PlatformUserEntity]), JwtModule.registerAsync({
    inject: [ConfigService], useFactory: (config: ConfigService) => ({ secret: config.get('JWT_SECRET', 'dev-secret') }),
  })],
  controllers: [DeveloperController], providers: [DeveloperService],
})
export class DeveloperModule {}
