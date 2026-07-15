import Decimal from 'decimal.js';

import type { TaxEngine } from '../tax-engine/domain/tax.types';
import type { TaxComponents, TaxResult } from '../calculation/domain/calculation.types';
import { CalculationService } from '../calculation/calculation.service';
import type { CurrencyConverter, CurrencyConversion } from '../currency/domain/currency.types';
import { ComparisonService } from './comparison.service';
import type { ComparisonInput } from './domain/comparison.types';

class LinearTax implements TaxEngine {
  public async calculate(
    taxYearId: string,
    _countryCode: string,
    components: TaxComponents,
  ): Promise<TaxResult> {
    const taxableIncome = components.baseSalary.plus(components.bonus).plus(components.commission);
    return {
      taxableIncome,
      estimatedIncomeTax: taxableIncome.times('0.2'),
      mandatoryDeductions: new Decimal(0),
      taxYearId,
      ruleVersion: 1,
      warnings: [],
    };
  }
}

class CountryTax implements TaxEngine {
  public calculate(
    taxYearId: string,
    countryCode: string,
    components: TaxComponents,
  ): Promise<TaxResult> {
    const taxableIncome = components.baseSalary.plus(components.bonus).plus(components.commission);
    return Promise.resolve({
      taxableIncome,
      estimatedIncomeTax: countryCode === 'BB' ? taxableIncome : new Decimal(0),
      mandatoryDeductions: new Decimal(0),
      taxYearId,
      ruleVersion: 1,
      warnings: [],
    });
  }
}

class FixedCurrency implements CurrencyConverter {
  public async convert(
    amount: Decimal.Value,
    base: string,
    target: string,
  ): Promise<CurrencyConversion> {
    const same = base.toUpperCase() === target.toUpperCase();
    const rate = same
      ? new Decimal(1)
      : base.toUpperCase() === 'EUR'
        ? new Decimal(2)
        : new Decimal('0.5');
    return {
      amount: new Decimal(amount).times(rate),
      rate,
      baseCurrency: base.toUpperCase(),
      targetCurrency: target.toUpperCase(),
      source: rate.eq(1) ? 'same-currency' : 'fixture',
      fetchedAt: new Date('2026-07-14T00:00:00.000Z'),
      stale: false,
      warnings: [],
    };
  }
}

const input: ComparisonInput = {
  offerA: {
    salary: '100000',
    salaryFrequency: 'annual',
    countryCode: 'AA',
    taxYearId: 'a',
    currency: 'USD',
    weeklyHours: '40',
    workingDaysPerWeek: '5',
    workingWeeksPerYear: '52',
    paidLeaveDays: '20',
  },
  offerB: {
    salary: '40000',
    salaryFrequency: 'annual',
    countryCode: 'BB',
    taxYearId: 'b',
    currency: 'EUR',
    weeklyHours: '35',
    workingDaysPerWeek: '5',
    workingWeeksPerYear: '52',
    paidLeaveDays: '25',
  },
  comparisonCurrency: 'USD',
};

describe('ComparisonService', () => {
  it('normalizes currencies, calculates A-minus-B deltas, reasons, and break-even', async () => {
    const service = new ComparisonService(
      new CalculationService(new LinearTax()),
      new FixedCurrency(),
    );
    const result = await service.compare(input);
    expect(result.normalizedOfferA.adjustedAnnualValue).toBe('80000.00');
    expect(result.normalizedOfferB.adjustedAnnualValue).toBe('64000.00');
    expect(result.deltas.adjustedAnnualValue).toBe('16000.00');
    expect(result.exchangeRates).toHaveLength(1);
    expect(result.reasons[0]?.code).toBe('ADJUSTED_VALUE_HIGHER_A');
    expect(result.reasons.some((reason) => reason.code === 'PAID_LEAVE_HIGHER_B')).toBe(true);
    expect(result.breakEven.converged).toBe(true);
    expect(result.breakEven.targetOffer).toBe('B');
    expect(result.breakEven.salary).toBe('50000.00');
  });

  it('can solve Offer A matching Offer B while retaining its salary frequency', async () => {
    const service = new ComparisonService(
      new CalculationService(new LinearTax()),
      new FixedCurrency(),
    );
    const result = await service.compare({ ...input, breakEvenTarget: 'A' });
    expect(result.breakEven.targetOffer).toBe('A');
    expect(result.breakEven.salaryFrequency).toBe('annual');
    expect(result.breakEven.converged).toBe(true);
  });

  it('returns an explicit warning when no valid break-even upper bound exists', async () => {
    const service = new ComparisonService(
      new CalculationService(new CountryTax()),
      new FixedCurrency(),
    );
    const result = await service.compare(input);
    expect(result.breakEven.converged).toBe(false);
    expect(result.breakEven.salary).toBeNull();
    expect(result.breakEven.warning).toBe('BREAK_EVEN_NO_VALID_BOUND');
    expect(result.warnings).toContain('BREAK_EVEN_NO_VALID_BOUND');
  });
});
