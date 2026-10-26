import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WeddingConfigEntity } from '../../database/entities';
import { OrganizationEntity, PlatformUserEntity, TenantEntity, TenantMemberEntity } from '../entities';
import { MembershipService } from '../tenancy/membership.service';
import { CustomizationController, PublicCustomizationController } from './customization.controller';
import { CustomizationService } from './customization.service';
@Module({ imports: [TypeOrmModule.forFeature([WeddingConfigEntity, OrganizationEntity, PlatformUserEntity, TenantEntity, TenantMemberEntity]), JwtModule.registerAsync({ inject: [ConfigService], useFactory: (config: ConfigService) => ({ secret: config.get('JWT_SECRET', 'dev-secret') }) })], controllers: [CustomizationController, PublicCustomizationController], providers: [CustomizationService, MembershipService] })
export class CustomizationModule {}
