import { Module } from '@nestjs/common';

import { TaxEngineModule } from '../tax-engine/tax-engine.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AuditService } from './audit.service';
import { TaxImportService } from './tax-import.service';

@Module({
  imports: [TaxEngineModule],
  controllers: [AdminController],
  providers: [AdminService, AuditService, TaxImportService],
  exports: [AuditService],
})
export class AdminModule {}
