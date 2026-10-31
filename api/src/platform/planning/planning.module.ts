import { PlanningRemindersService } from './planning-reminders.service';
import { NotificationDeliveryModule } from '../notifications/notification-delivery.module';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlatformUserEntity } from '../entities';
import { PlanningController } from './planning.controller';
import { PlanningService } from './planning.service';
@Module({
  imports:[NotificationDeliveryModule,TypeOrmModule.forFeature([PlatformUserEntity]),JwtModule.registerAsync({inject:[ConfigService],useFactory:(config:ConfigService)=>({secret:config.get('JWT_SECRET','dev-secret')})})],
  controllers:[PlanningController],providers:[PlanningService,PlanningRemindersService],exports:[PlanningService],
})
export class PlanningModule {}
