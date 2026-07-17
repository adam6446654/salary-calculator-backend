import { Module } from '@nestjs/common';

import { AdminModule } from '../admin/admin.module';
import { AdminFeatureFlagsController } from './admin-feature-flags.controller';
import { FeatureFlagsController } from './feature-flags.controller';
import { FeatureFlagsService } from './feature-flags.service';

@Module({
  imports: [AdminModule],
  controllers: [FeatureFlagsController, AdminFeatureFlagsController],
  providers: [FeatureFlagsService],
  exports: [FeatureFlagsService],
})
export class FeatureFlagsModule {}
