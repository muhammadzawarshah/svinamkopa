import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlatformUserEntity } from '../entities';
import { BillingModule } from '../billing/billing.module';
import { StorageService } from './storage.service';
import { WeddingDateService } from './wedding-date.service';
import { CustomerDataController } from './customer-data.controller';
import { CustomerDataService } from './customer-data.service';
@Global()
@Module({
 imports:[BillingModule,TypeOrmModule.forFeature([PlatformUserEntity]),JwtModule.registerAsync({inject:[ConfigService],useFactory:(config:ConfigService)=>({secret:config.get('JWT_SECRET','dev-secret')})})],
 controllers:[CustomerDataController],providers:[StorageService,WeddingDateService,CustomerDataService],exports:[StorageService,WeddingDateService]
})
export class CustomerDataModule {}
