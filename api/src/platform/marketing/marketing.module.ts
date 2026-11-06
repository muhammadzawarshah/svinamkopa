import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LandingCopyEntity, PlatformUserEntity, SiteAssetEntity } from '../entities';
import { MarketingController } from './marketing.controller';
import { LandingCopyController } from './landing-copy.controller';
import { MarketingService } from './marketing.service';
import { LandingCopyService } from './landing-copy.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([SiteAssetEntity, PlatformUserEntity, LandingCopyEntity]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.get('JWT_SECRET', 'dev-secret') }),
    }),
  ],
  controllers: [MarketingController, LandingCopyController],
  providers: [MarketingService, LandingCopyService],
})
export class MarketingModule {}
