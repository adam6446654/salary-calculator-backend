import type Decimal from 'decimal.js';

export interface StoredExchangeRate {
  baseCurrency: string;
  targetCurrency: string;
  rate: Decimal.Value;
  source: string;
  fetchedAt: Date;
}

export interface CurrencyRateRepository {
  findLatest(baseCurrency: string, targetCurrency: string): Promise<StoredExchangeRate | null>;
}

export interface CurrencyConversion {
  amount: Decimal;
  rate: Decimal;
  baseCurrency: string;
  targetCurrency: string;
  source: string;
  fetchedAt: Date;
  stale: boolean;
  warnings: string[];
}

export interface CurrencyConverter {
  convert(
    amount: Decimal.Value,
    baseCurrency: string,
    targetCurrency: string,
  ): Promise<CurrencyConversion>;
}
