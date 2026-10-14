import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service';

/** Global: invitations go out from several places and none of them should
 *  have to import a module to say "and email them a copy". */
@Global()
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
