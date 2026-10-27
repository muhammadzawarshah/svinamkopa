import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrganizationEntity, PlatformUserEntity, TenantEntity } from '../entities';
import { NotificationDeliveryModule } from '../notifications/notification-delivery.module';
import { TeamChatController } from './team-chat.controller';
import { TaskDeadlineService } from './task-deadline.service';
import { TeamChatService } from './team-chat.service';
import { TeamTaskEntity } from './team-task.entity';
import { TeamMessageEntity } from './team-message.entity';

@Module({
  imports: [NotificationDeliveryModule,
    TypeOrmModule.forFeature([TeamTaskEntity, TeamMessageEntity, OrganizationEntity, PlatformUserEntity, TenantEntity]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.get('JWT_SECRET', 'dev-secret') }),
    }),
  ],
  controllers: [TeamChatController], providers: [TeamChatService, TaskDeadlineService],
})
export class TeamChatModule {}
