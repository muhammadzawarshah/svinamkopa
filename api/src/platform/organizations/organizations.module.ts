import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AccessCodeEntity,
  FamilyMemberEntity,
  GalleryItemEntity,
  PaymentMethodEntity,
  WeddingConfigEntity,
  WeddingEventEntity,
} from '../../database/entities';
import { PlatformAuthModule } from '../auth/platform-auth.module';
import { BillingModule } from '../billing/billing.module';
import {
  OrganizationEntity,
  PlatformUserEntity,
  SubscriptionEntity,
  TenantEntity,
  TenantInviteEntity,
  TenantMemberEntity,
} from '../entities';
import { InvitesController } from './invites.controller';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      OrganizationEntity,
      TenantEntity,
      PlatformUserEntity,
      TenantMemberEntity,
      TenantInviteEntity,
      SubscriptionEntity,
      AccessCodeEntity,
      WeddingConfigEntity,
      WeddingEventEntity,
      FamilyMemberEntity,
      GalleryItemEntity,
      PaymentMethodEntity,
    ]),
    // Accepting an invitation signs the new client straight in, which needs
    // the same token issuer the login endpoint uses.
    PlatformAuthModule,
    BillingModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.get('JWT_SECRET', 'dev-secret') }),
    }),
  ],
  controllers: [OrganizationsController, InvitesController],
  providers: [OrganizationsService],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
