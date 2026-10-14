import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { VisitorPreviewEntity } from '../../database/entities';
import { AccessController } from './access.controller';
import { AccessService } from './access.service';

@Module({
  imports: [TypeOrmModule.forFeature([VisitorPreviewEntity])],
  controllers: [AccessController],
  providers: [AccessService],
})
export class AccessModule {}
