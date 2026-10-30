import { Module } from '@nestjs/common';
import { PlansModule } from '../plans/plans.module';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';

/** The support assistant: an AI guide that explains the platform and never acts on it. */
@Module({
  imports: [PlansModule],
  controllers: [AssistantController],
  providers: [AssistantService],
})
export class AssistantModule {}
