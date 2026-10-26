import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { PushProvider } from './push.provider';
@Module({ providers: [NotificationsService, PushProvider], exports: [NotificationsService] })
export class NotificationDeliveryModule {}
