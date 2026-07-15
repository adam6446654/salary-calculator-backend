import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Decimal from 'decimal.js';

import { PrismaService } from '../../common/database/prisma.service';

interface ProviderResponse {
  rates?: Record<string, number | string>;
}

@Injectable()
export class CurrencyRateRefreshService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  public async refresh(): Promise<{ pairs: number; fetchedAt: Date }> {
    const providerUrl = this.config.get<string>('CURRENCY_PROVIDER_URL');
    if (!providerUrl) throw new Error('Currency provider is not configured');
    const currencies = await this.prisma.country.findMany({
      where: { active: true },
      distinct: ['defaultCurrency'],
      select: { defaultCurrency: true },
    });
    const symbols = [...new Set(['USD', ...currencies.map((item) => item.defaultCurrency)])];
    const url = new URL(providerUrl);
    url.searchParams.set('base', 'USD');
    url.searchParams.set('symbols', symbols.join(','));
    const key = this.config.get<string>('CURRENCY_API_KEY');
    if (key) url.searchParams.set('access_key', key);
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`Currency provider returned HTTP ${response.status}`);
    const body = (await response.json()) as ProviderResponse;
    if (!body.rates || Object.keys(body.rates).length === 0)
      throw new Error('Currency provider returned no rates');
    const usdRates = new Map<string, Decimal>([['USD', new Decimal(1)]]);
    for (const [currency, rate] of Object.entries(body.rates)) {
      const parsed = new Decimal(rate);
      if (parsed.isFinite() && parsed.gt(0)) usdRates.set(currency.toUpperCase(), parsed);
    }
    const fetchedAt = new Date();
    const rows: Array<{
      baseCurrency: string;
      targetCurrency: string;
      rate: string;
      source: string;
      fetchedAt: Date;
    }> = [];
    for (const [base, baseRate] of usdRates) {
      for (const [target, targetRate] of usdRates) {
        if (base !== target) {
          rows.push({
            baseCurrency: base,
            targetCurrency: target,
            rate: targetRate.div(baseRate).toFixed(12),
            source: new URL(providerUrl).hostname,
            fetchedAt,
          });
        }
      }
    }
    if (rows.length === 0) throw new Error('Currency provider did not cover configured currencies');
    await this.prisma.exchangeRate.createMany({ data: rows });
    return { pairs: rows.length, fetchedAt };
  }
}
