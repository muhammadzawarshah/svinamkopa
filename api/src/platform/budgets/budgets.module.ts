import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlatformUserEntity } from '../entities';
import { BudgetsController } from './budgets.controller';
import { BudgetsService } from './budgets.service';
@Module({imports:[TypeOrmModule.forFeature([PlatformUserEntity]),JwtModule.registerAsync({inject:[ConfigService],useFactory:(config:ConfigService)=>({secret:config.get('JWT_SECRET','dev-secret')})})],controllers:[BudgetsController],providers:[BudgetsService]})
export class BudgetsModule {}
