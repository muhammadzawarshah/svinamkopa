import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessCodeEntity } from '../../database/entities';
import { BillingModule } from '../billing/billing.module';
import { OrganizationEntity, TenantEntity, TenantMemberEntity } from '../entities';
import { SiteController } from './site.controller';
import { FeatureGateService } from './feature-gate.service';
import { MembershipService } from './membership.service';
import { SiteProvisioningService } from './site-provisioning.service';
import { TenantService } from './tenant.service';

/**
 * Global because TenantMiddleware runs for every route in the application and
 * needs TenantService from the root injector — and because every feature
 * module ends up resolving a workspace one way or another.
 */
@Global()
@Module({
  // SiteController exposes the current package features to a public customer
  // site, so it needs the exported subscription service as well.
  imports: [TypeOrmModule.forFeature([TenantEntity, AccessCodeEntity, TenantMemberEntity, OrganizationEntity]), BillingModule],
  controllers: [SiteController],
  providers: [TenantService, SiteProvisioningService, MembershipService, FeatureGateService],
  exports: [TenantService, SiteProvisioningService, MembershipService, FeatureGateService],
})
export class TenancyModule {}
