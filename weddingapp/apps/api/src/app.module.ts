import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminModule } from './modules/admin/admin.module';
import { AccessModule } from './modules/access/access.module';
import { AuthModule } from './modules/auth/auth.module';
import { ChatbotModule } from './modules/chatbot/chatbot.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { WeddingModule } from './modules/wedding/wedding.module';
@Module({ imports: [ConfigModule.forRoot({ isGlobal: true }), TypeOrmModule.forRootAsync({ inject: [ConfigService], useFactory: (config: ConfigService) => ({ type: 'postgres', url: config.get('DATABASE_URL', 'postgres://wedding:wedding@localhost:5432/wedding'), autoLoadEntities: true, synchronize: config.get('NODE_ENV') !== 'production', retryAttempts: 2, retryDelay: 1000 }) }), AccessModule, AuthModule, WeddingModule, UploadsModule, ChatbotModule, AdminModule] })
export class AppModule {}
