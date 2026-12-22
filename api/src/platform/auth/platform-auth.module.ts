import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessCodeEntity, WeddingConfigEntity } from '../../database/entities';
import { BillingModule } from '../billing/billing.module';
import {
  LoginEventEntity,
  OrganizationEntity,
  AuthCodeEntity,
  PasswordResetEntity,
  PlatformUserEntity,
  TenantEntity,
} from '../entities';
import { TenancyModule } from '../tenancy/tenancy.module';
import { NotificationDeliveryModule } from '../notifications/notification-delivery.module';
import { AuthCodeService } from './auth-code.service';
import { PlatformAuthController } from './platform-auth.controller';
import { PlatformAuthService } from './platform-auth.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([PlatformUserEntity, LoginEventEntity, TenantEntity, AccessCodeEntity, OrganizationEntity, WeddingConfigEntity, PasswordResetEntity, AuthCodeEntity]),
    TenancyModule,
    BillingModule,
    NotificationDeliveryModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.get('JWT_SECRET', 'dev-secret') }),
    }),
  ],
  controllers: [PlatformAuthController],
  providers: [PlatformAuthService, AuthCodeService],
  exports: [PlatformAuthService],
})
export class PlatformAuthModule {}
