import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { PrismaService } from '../src/common/database/prisma.service';
import { AdminController } from '../src/modules/admin/admin.controller';
import { AdminService } from '../src/modules/admin/admin.service';
import { TaxImportService } from '../src/modules/admin/tax-import.service';
import { AuthController } from '../src/modules/auth/auth.controller';
import { AuthService } from '../src/modules/auth/auth.service';
import { CalculationController } from '../src/modules/calculation/calculation.controller';
import { CalculationService } from '../src/modules/calculation/calculation.service';
import { ComparisonController } from '../src/modules/comparison/comparison.controller';
import { ComparisonService } from '../src/modules/comparison/comparison.service';
import { CurrencyController } from '../src/modules/currency/currency.controller';
import { CurrencyService } from '../src/modules/currency/currency.service';
import { ExportsController } from '../src/modules/exports/exports.controller';
import { ExportsService } from '../src/modules/exports/exports.service';
import { AdminFeatureFlagsController } from '../src/modules/feature-flags/admin-feature-flags.controller';
import { FeatureFlagsController } from '../src/modules/feature-flags/feature-flags.controller';
import { FeatureFlagsService } from '../src/modules/feature-flags/feature-flags.service';
import { AdminConsentController } from '../src/modules/consent/admin-consent.controller';
import { ConsentController } from '../src/modules/consent/consent.controller';
import { ConsentService } from '../src/modules/consent/consent.service';
import { ProvidersController } from '../src/modules/providers/providers.controller';
import { ProvidersService } from '../src/modules/providers/providers.service';
import { AdminDataSourcesController } from '../src/modules/data-sources/admin-data-sources.controller';
import { DataSourcesController } from '../src/modules/data-sources/data-sources.controller';
import { DataSourcesService } from '../src/modules/data-sources/data-sources.service';
import { HealthController } from '../src/modules/health/health.controller';
import { SavedCalculationsController } from '../src/modules/saved-work/saved-calculations.controller';
import { SavedCalculationsService } from '../src/modules/saved-work/saved-calculations.service';
import { SavedComparisonsController } from '../src/modules/saved-work/saved-comparisons.controller';
import { SavedComparisonsService } from '../src/modules/saved-work/saved-comparisons.service';
import { SharingController } from '../src/modules/sharing/sharing.controller';
import { SharingService } from '../src/modules/sharing/sharing.service';
import { TaxReferenceController } from '../src/modules/tax-reference/tax-reference.controller';
import { TaxReferenceService } from '../src/modules/tax-reference/tax-reference.service';
import { UsersController } from '../src/modules/users/users.controller';
import { AuditService } from '../src/modules/admin/audit.service';

const stub = {};

@Module({
  controllers: [
    CalculationController,
    ComparisonController,
    TaxReferenceController,
    HealthController,
    AuthController,
    SavedCalculationsController,
    SavedComparisonsController,
    SharingController,
    AdminController,
    ExportsController,
    UsersController,
    CurrencyController,
    FeatureFlagsController,
    AdminFeatureFlagsController,
    ConsentController,
    AdminConsentController,
    ProvidersController,
    DataSourcesController,
    AdminDataSourcesController,
  ],
  providers: [
    { provide: CalculationService, useValue: stub },
    { provide: ComparisonService, useValue: stub },
    { provide: TaxReferenceService, useValue: stub },
    { provide: PrismaService, useValue: stub },
    { provide: ConfigService, useValue: stub },
    { provide: AuthService, useValue: stub },
    { provide: SavedCalculationsService, useValue: stub },
    { provide: SavedComparisonsService, useValue: stub },
    { provide: SharingService, useValue: stub },
    { provide: AdminService, useValue: stub },
    { provide: TaxImportService, useValue: stub },
    { provide: ExportsService, useValue: stub },
    { provide: CurrencyService, useValue: stub },
    { provide: FeatureFlagsService, useValue: stub },
    { provide: ConsentService, useValue: stub },
    { provide: ProvidersService, useValue: stub },
    { provide: DataSourcesService, useValue: stub },
    { provide: AuditService, useValue: stub },
  ],
})
export class OpenApiAppModule {}
