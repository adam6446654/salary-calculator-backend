import { Module } from '@nestjs/common';

import { TaxReferenceController } from './tax-reference.controller';
import { TaxReferenceService } from './tax-reference.service';

@Module({ controllers: [TaxReferenceController], providers: [TaxReferenceService] })
export class TaxReferenceModule {}
