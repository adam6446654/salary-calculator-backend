import { Module } from '@nestjs/common';

import { CalculationModule } from '../calculation/calculation.module';
import { ComparisonModule } from '../comparison/comparison.module';
import { SavedCalculationsController } from './saved-calculations.controller';
import { SavedCalculationsService } from './saved-calculations.service';
import { SavedComparisonsController } from './saved-comparisons.controller';
import { SavedComparisonsService } from './saved-comparisons.service';

@Module({
  imports: [CalculationModule, ComparisonModule],
  controllers: [SavedCalculationsController, SavedComparisonsController],
  providers: [SavedCalculationsService, SavedComparisonsService],
  exports: [SavedCalculationsService, SavedComparisonsService],
})
export class SavedWorkModule {}
