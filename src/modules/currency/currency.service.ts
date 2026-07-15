import { Inject, Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';

import { decimal } from '../../common/financial/decimal';
import { ExchangeRateUnavailableError } from './currency-errors';
import type {
  CurrencyConversion,
  CurrencyConverter,
  CurrencyRateRepository,
} from './domain/currency.types';

export const CURRENCY_RATE_REPOSITORY = Symbol('CURRENCY_RATE_REPOSITORY');

@Injectable()
export class CurrencyService implements CurrencyConverter {
  public constructor(
    @Inject(CURRENCY_RATE_REPOSITORY) private readonly repository: CurrencyRateRepository,
    private readonly staleAfterHours = 24,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  public async convert(
    amount: Decimal.Value,
    baseCurrencyInput: string,
    targetCurrencyInput: string,
  ): Promise<CurrencyConversion> {
    const baseCurrency = baseCurrencyInput.toUpperCase();
    const targetCurrency = targetCurrencyInput.toUpperCase();
    if (baseCurrency === targetCurrency) {
      return {
        amount: decimal(amount),
        rate: new Decimal(1),
        baseCurrency,
        targetCurrency,
        source: 'same-currency',
        fetchedAt: this.clock(),
        stale: false,
        warnings: [],
      };
    }

    const direct = await this.repository.findLatest(baseCurrency, targetCurrency);
    const inverse = direct ? null : await this.repository.findLatest(targetCurrency, baseCurrency);
    const stored = direct ?? inverse;
    if (!stored || decimal(stored.rate).lte(0)) {
      throw new ExchangeRateUnavailableError(baseCurrency, targetCurrency);
    }
    const rate = direct ? decimal(stored.rate) : new Decimal(1).div(decimal(stored.rate));
    const ageMs = this.clock().getTime() - stored.fetchedAt.getTime();
    const stale = ageMs > this.staleAfterHours * 60 * 60 * 1000;
    return {
      amount: decimal(amount).times(rate),
      rate,
      baseCurrency,
      targetCurrency,
      source: stored.source,
      fetchedAt: stored.fetchedAt,
      stale,
      warnings: stale ? ['EXCHANGE_RATE_STALE'] : [],
    };
  }
}
