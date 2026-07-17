import { Module } from '@nestjs/common';

import { AdminModule } from '../admin/admin.module';
import { AdminDataSourcesController } from './admin-data-sources.controller';
import { DataSourcesController } from './data-sources.controller';
import { DataSourcesService } from './data-sources.service';

@Module({
  imports: [AdminModule],
  controllers: [DataSourcesController, AdminDataSourcesController],
  providers: [DataSourcesService],
  exports: [DataSourcesService],
})
export class DataSourcesModule {}
