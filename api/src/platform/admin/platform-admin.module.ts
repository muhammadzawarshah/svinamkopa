import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessCodeEntity, GuestUploadEntity } from '../../database/entities';
import { BillingModule } from '../billing/billing.module';
import {
  LoginEventEntity,
  OrganizationEntity,
  PaymentEntity,
  PlanEntity,
  PlatformUserEntity,
  SubscriptionEntity,
  TenantEntity,
} from '../entities';
import { PlatformAdminController } from './platform-admin.controller';
import { PlatformAdminService } from './platform-admin.service';
import { BusinessDashboardController } from './business-dashboard.controller';
import { BusinessDashboardService } from './business-dashboard.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      TenantEntity,
      OrganizationEntity,
      PlatformUserEntity,
      SubscriptionEntity,
      PaymentEntity,
      LoginEventEntity,
      PlanEntity,
      GuestUploadEntity,
      AccessCodeEntity,
    ]),
    BillingModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.get('JWT_SECRET', 'dev-secret') }),
    }),
  ],
  controllers: [PlatformAdminController, BusinessDashboardController],
  providers: [PlatformAdminService, BusinessDashboardService],
})
export class PlatformAdminModule {}
