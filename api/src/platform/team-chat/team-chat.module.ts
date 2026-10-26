import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrganizationEntity, PlatformUserEntity } from '../entities';
import { TeamChatController } from './team-chat.controller';
import { TeamChatService } from './team-chat.service';
import { TeamTaskEntity } from './team-task.entity';
import { TeamMessageEntity } from './team-message.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([TeamTaskEntity, TeamMessageEntity, OrganizationEntity, PlatformUserEntity]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.get('JWT_SECRET', 'dev-secret') }),
    }),
  ],
  controllers: [TeamChatController], providers: [TeamChatService],
})
export class TeamChatModule {}
