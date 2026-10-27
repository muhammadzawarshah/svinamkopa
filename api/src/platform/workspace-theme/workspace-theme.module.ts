import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrganizationEntity, PlatformUserEntity } from '../entities';
import { WorkspaceThemeEntity } from './workspace-theme.entity';
import { WorkspaceThemeController } from './workspace-theme.controller';
import { WorkspaceThemeService } from './workspace-theme.service';
@Module({
  imports: [TypeOrmModule.forFeature([WorkspaceThemeEntity, OrganizationEntity, PlatformUserEntity]),
    JwtModule.registerAsync({ inject: [ConfigService], useFactory: (config: ConfigService) => ({ secret: config.get('JWT_SECRET', 'dev-secret') }) })],
  controllers: [WorkspaceThemeController], providers: [WorkspaceThemeService],
})
export class WorkspaceThemeModule {}
