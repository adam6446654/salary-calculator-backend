import { Module } from '@nestjs/common';

import { AdminModule } from '../admin/admin.module';
import { AdminConsentController } from './admin-consent.controller';
import { ConsentController } from './consent.controller';
import { ConsentService } from './consent.service';

@Module({
  imports: [AdminModule],
  controllers: [ConsentController, AdminConsentController],
  providers: [ConsentService],
  exports: [ConsentService],
})
export class ConsentModule {}
