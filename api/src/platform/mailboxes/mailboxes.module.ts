import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlatformUserEntity } from '../entities';
import { MailboxesService } from './mailboxes.service';
import { MailboxesController } from './mailboxes.controller';
@Module({
  imports: [TypeOrmModule.forFeature([PlatformUserEntity]), JwtModule.registerAsync({ inject: [ConfigService], useFactory: (config: ConfigService) => ({ secret: config.get('JWT_SECRET', 'dev-secret') }) })],
  providers: [MailboxesService], controllers: [MailboxesController],
})
export class MailboxesModule {}
