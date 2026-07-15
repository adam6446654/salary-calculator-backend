import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';

import { StorageModule } from '../storage/storage.module';
import { CurrencyModule } from '../currency/currency.module';
import { JobsService, MAINTENANCE_QUEUE } from './jobs.service';

@Module({
  imports: [BullModule.registerQueue({ name: MAINTENANCE_QUEUE }), StorageModule, CurrencyModule],
  providers: [JobsService],
  exports: [JobsService],
})
export class JobsModule {}
