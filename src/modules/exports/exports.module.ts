import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';

import { StorageModule } from '../storage/storage.module';
import { ExportRendererService } from './export-renderer.service';
import { ExportsController } from './exports.controller';
import { EXPORT_QUEUE, ExportsService } from './exports.service';

@Module({
  imports: [BullModule.registerQueue({ name: EXPORT_QUEUE }), StorageModule],
  controllers: [ExportsController],
  providers: [ExportsService, ExportRendererService],
  exports: [ExportsService, ExportRendererService],
})
export class ExportsModule {}
