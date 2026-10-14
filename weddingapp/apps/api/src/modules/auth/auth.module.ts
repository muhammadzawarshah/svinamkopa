import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { AccessCodeEntity } from '../../database/entities';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
@Module({
  imports: [
    TypeOrmModule.forFeature([AccessCodeEntity]),
    JwtModule.registerAsync({ inject: [ConfigService], useFactory: (config: ConfigService) => ({ secret: config.get('JWT_SECRET', 'dev-secret'), signOptions: { expiresIn: '12h' } }) }),
  ],
  controllers: [AuthController],
  providers: [AuthService],
})
export class AuthModule {}
