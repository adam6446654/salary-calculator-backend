import { Module } from '@nestjs/common';

import { PrismaTaxDatasetRepository } from './prisma-tax-dataset.repository';
import { TaxDatasetValidator } from './tax-dataset-validator';
import { TAX_DATASET_REPOSITORY, TaxEngineService } from './tax-engine.service';

@Module({
  providers: [
    TaxDatasetValidator,
    TaxEngineService,
    PrismaTaxDatasetRepository,
    { provide: TAX_DATASET_REPOSITORY, useExisting: PrismaTaxDatasetRepository },
  ],
  exports: [TaxEngineService, TaxDatasetValidator],
})
export class TaxEngineModule {}
