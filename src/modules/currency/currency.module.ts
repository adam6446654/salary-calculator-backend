import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { CURRENCY_RATE_REPOSITORY, CurrencyService } from './currency.service';
import { PrismaCurrencyRateRepository } from './prisma-currency-rate.repository';
import { CurrencyRateRefreshService } from './currency-rate-refresh.service';
import { CurrencyController } from './currency.controller';

@Module({
  controllers: [CurrencyController],
  providers: [
    PrismaCurrencyRateRepository,
    CurrencyRateRefreshService,
    { provide: CURRENCY_RATE_REPOSITORY, useExisting: PrismaCurrencyRateRepository },
    {
      provide: CurrencyService,
      inject: [CURRENCY_RATE_REPOSITORY, ConfigService],
      useFactory: (
        repository: PrismaCurrencyRateRepository,
        config: ConfigService,
      ): CurrencyService =>
        new CurrencyService(repository, config.get<number>('CURRENCY_RATE_STALE_HOURS', 24)),
    },
  ],
  exports: [CurrencyService, CurrencyRateRefreshService],
})
export class CurrencyModule {}
