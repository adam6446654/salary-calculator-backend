import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../common/database/prisma.service';
import type { CurrencyRateRepository, StoredExchangeRate } from './domain/currency.types';

@Injectable()
export class PrismaCurrencyRateRepository implements CurrencyRateRepository {
  public constructor(private readonly prisma: PrismaService) {}

  public async findLatest(
    baseCurrency: string,
    targetCurrency: string,
  ): Promise<StoredExchangeRate | null> {
    const rate = await this.prisma.exchangeRate.findFirst({
      where: { baseCurrency, targetCurrency },
      orderBy: { fetchedAt: 'desc' },
    });
    return rate
      ? {
          baseCurrency: rate.baseCurrency,
          targetCurrency: rate.targetCurrency,
          rate: rate.rate.toString(),
          source: rate.source,
          fetchedAt: rate.fetchedAt,
        }
      : null;
  }
}
