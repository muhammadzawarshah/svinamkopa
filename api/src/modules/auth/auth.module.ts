import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { AccessCodeEntity } from '../../database/entities';
import { PlatformAuthGuard } from '../../platform/auth/platform-auth.guard';
import { PlatformUserEntity } from '../../platform/entities';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { LoginAttemptTracker } from './login-attempt-tracker.service';
@Module({
  imports: [
    // PlatformUserEntity is here for PlatformAuthGuard, which guards the
    // site-session exchange: it verifies the customer's product session.
    TypeOrmModule.forFeature([AccessCodeEntity, PlatformUserEntity]),
    JwtModule.registerAsync({ inject: [ConfigService], useFactory: (config: ConfigService) => ({ secret: config.get('JWT_SECRET', 'dev-secret'), signOptions: { expiresIn: '12h' } }) }),
  ],
  controllers: [AuthController],
  providers: [AuthService, LoginAttemptTracker, PlatformAuthGuard],
})
export class AuthModule {}
