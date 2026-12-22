import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlatformUserEntity } from '../entities';
import { MailboxesService } from './mailboxes.service';
import { MailboxesController } from './mailboxes.controller';
import { MailboxWatcherService } from './mailbox-watcher.service';
import { NotificationDeliveryModule } from '../notifications/notification-delivery.module';
@Module({
  imports: [NotificationDeliveryModule, TypeOrmModule.forFeature([PlatformUserEntity]), JwtModule.registerAsync({ inject: [ConfigService], useFactory: (config: ConfigService) => ({ secret: config.get('JWT_SECRET', 'dev-secret') }) })],
  providers: [MailboxesService, MailboxWatcherService], controllers: [MailboxesController],
})
export class MailboxesModule {}
