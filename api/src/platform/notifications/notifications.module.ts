import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BillingModule } from '../billing/billing.module';
import { PlanEntity, PlatformUserEntity, SubscriptionEntity } from '../entities';
import { AlertsService } from './alerts.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { PushProvider } from './push.provider';

/**
 * Global so storage can raise a warning straight after an upload without the
 * customer-data module depending on this one explicitly.
 */
@Global()
@Module({
  imports: [
    BillingModule,
    TypeOrmModule.forFeature([SubscriptionEntity, PlanEntity, PlatformUserEntity]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.get('JWT_SECRET', 'dev-secret') }),
    }),
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService, AlertsService, PushProvider],
  exports: [NotificationsService, AlertsService],
})
export class NotificationsModule {}
