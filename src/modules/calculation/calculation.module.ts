import { Module } from '@nestjs/common';

import { TaxEngineModule } from '../tax-engine/tax-engine.module';
import { TaxEngineService } from '../tax-engine/tax-engine.service';
import { CalculationController } from './calculation.controller';
import { CalculationService, TAX_ENGINE } from './calculation.service';

@Module({
  imports: [TaxEngineModule],
  controllers: [CalculationController],
  providers: [CalculationService, { provide: TAX_ENGINE, useExisting: TaxEngineService }],
  exports: [CalculationService],
})
export class CalculationModule {}
