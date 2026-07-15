import { Module } from '@nestjs/common';

import { SharingController } from './sharing.controller';
import { SharingService } from './sharing.service';
import { EmailModule } from '../email/email.module';

@Module({
  imports: [EmailModule],
  controllers: [SharingController],
  providers: [SharingService],
  exports: [SharingService],
})
export class SharingModule {}
