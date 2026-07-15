import type { CurrencyRateRepository } from './domain/currency.types';
import { ExchangeRateUnavailableError } from './currency-errors';
import { CurrencyService } from './currency.service';

describe('CurrencyService', () => {
  const now = new Date('2026-07-14T12:00:00.000Z');

  it('uses an exact same-currency fast path without repository access', async () => {
    const repository: CurrencyRateRepository = { findLatest: jest.fn() };
    const result = await new CurrencyService(repository, 24, () => now).convert(
      '1.23456789',
      'usd',
      'USD',
    );
    expect(result.amount.toFixed()).toBe('1.23456789');
    expect(result.rate.toFixed()).toBe('1');
    expect(repository.findLatest).not.toHaveBeenCalled();
  });

  it('converts using a decimal direct rate and provider metadata', async () => {
    const repository: CurrencyRateRepository = {
      findLatest: async () => ({
        baseCurrency: 'USD',
        targetCurrency: 'EUR',
        rate: '0.912345678901',
        source: 'test-provider',
        fetchedAt: new Date('2026-07-14T11:00:00.000Z'),
      }),
    };
    const result = await new CurrencyService(repository, 24, () => now).convert(
      '100',
      'USD',
      'EUR',
    );
    expect(result.amount.toFixed()).toBe('91.2345678901');
    expect(result.stale).toBe(false);
    expect(result.source).toBe('test-provider');
  });

  it('uses inverse last-known-good rates and flags stale data', async () => {
    const repository: CurrencyRateRepository = {
      findLatest: async (base) =>
        base === 'USD'
          ? null
          : {
              baseCurrency: 'EUR',
              targetCurrency: 'USD',
              rate: '2',
              source: 'cache',
              fetchedAt: new Date('2026-07-12T00:00:00.000Z'),
            },
    };
    const result = await new CurrencyService(repository, 24, () => now).convert(
      '100',
      'USD',
      'EUR',
    );
    expect(result.amount.toFixed()).toBe('50');
    expect(result.stale).toBe(true);
    expect(result.warnings).toContain('EXCHANGE_RATE_STALE');
  });

  it('fails when no safe rate exists', async () => {
    const repository: CurrencyRateRepository = { findLatest: async () => null };
    await expect(new CurrencyService(repository).convert(1, 'USD', 'EUR')).rejects.toBeInstanceOf(
      ExchangeRateUnavailableError,
    );
  });
});
