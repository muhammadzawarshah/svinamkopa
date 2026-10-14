import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessCodeEntity } from '../../database/entities';
import { PlatformUserEntity } from '../../platform/entities';
import { AccessCodesController } from './access-codes.controller';
import { AccessCodesService } from './access-codes.service';
import { SuperAdminGuard } from './super-admin.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([AccessCodeEntity, PlatformUserEntity]),
    JwtModule.registerAsync({ inject: [ConfigService], useFactory: (config: ConfigService) => ({ secret: config.get('JWT_SECRET', 'dev-secret') }) }),
  ],
  controllers: [AccessCodesController],
  providers: [AccessCodesService, SuperAdminGuard],
  exports: [SuperAdminGuard],
})
export class AccessCodesModule {}
