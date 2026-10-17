import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrganizationEntity, PaymentEntity, PlanEntity, PlatformUserEntity, SubscriptionEntity, TenantEntity } from '../entities';
import { PlansModule } from '../plans/plans.module';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { PayPalProvider } from './paypal.provider';
import { StripeProvider } from './stripe.provider';
import { SubscriptionsService } from './subscriptions.service';

@Module({
  imports: [
    // Tenant + organisation are read at checkout to work out the organiser's
    // commission on the sale.
    TypeOrmModule.forFeature([PlanEntity, PaymentEntity, SubscriptionEntity, PlatformUserEntity, TenantEntity, OrganizationEntity]),
    PlansModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.get('JWT_SECRET', 'dev-secret') }),
    }),
  ],
  controllers: [BillingController],
  providers: [BillingService, SubscriptionsService, StripeProvider, PayPalProvider],
  exports: [BillingService, SubscriptionsService],
})
export class BillingModule {}
