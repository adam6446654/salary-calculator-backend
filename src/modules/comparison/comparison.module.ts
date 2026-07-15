import { Module } from '@nestjs/common';

import { CalculationModule } from '../calculation/calculation.module';
import { CurrencyModule } from '../currency/currency.module';
import { CurrencyService } from '../currency/currency.service';
import { ComparisonController } from './comparison.controller';
import { ComparisonService, CURRENCY_CONVERTER } from './comparison.service';

@Module({
  imports: [CalculationModule, CurrencyModule],
  controllers: [ComparisonController],
  providers: [ComparisonService, { provide: CURRENCY_CONVERTER, useExisting: CurrencyService }],
  exports: [ComparisonService],
})
export class ComparisonModule {}
