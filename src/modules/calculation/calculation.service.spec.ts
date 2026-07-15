import Decimal from 'decimal.js';

import type { TaxEngine } from '../tax-engine/domain/tax.types';
import { CalculationService } from './calculation.service';
import type { OfferInput, TaxComponents, TaxResult } from './domain/calculation.types';

class FixedTaxEngine implements TaxEngine {
  public lastComponents?: TaxComponents;

  public async calculate(
    taxYearId: string,
    _countryCode: string,
    components: TaxComponents,
  ): Promise<TaxResult> {
    this.lastComponents = components;
    const taxableIncome = components.baseSalary.plus(components.bonus).plus(components.commission);
    return {
      taxableIncome,
      estimatedIncomeTax: taxableIncome.times('0.20'),
      mandatoryDeductions: Decimal.min(taxableIncome.times('0.05'), new Decimal(5000)),
      taxYearId,
      ruleVersion: 3,
      warnings: [],
    };
  }
}

const baseInput: OfferInput = {
  salary: '100000',
  salaryFrequency: 'annual',
  countryCode: 'TS',
  taxYearId: 'tax-year',
  currency: 'TST',
  weeklyHours: '40',
  workingDaysPerWeek: '5',
  workingWeeksPerYear: '52',
};

describe('CalculationService', () => {
  let taxEngine: FixedTaxEngine;
  let service: CalculationService;

  beforeEach(() => {
    taxEngine = new FixedTaxEngine();
    service = new CalculationService(taxEngine);
  });

  it.each([
    ['annual', '100000', '100000.00'],
    ['monthly', '1000', '12000.00'],
    ['weekly', '1000', '52000.00'],
    ['daily', '100', '26000.00'],
    ['hourly', '10', '20800.00'],
  ] as const)('annualizes %s salary exactly', async (frequency, salary, expected) => {
    const result = await service.calculate({ ...baseInput, salaryFrequency: frequency, salary });
    expect(result.baseAnnualSalary).toBe(expected);
  });

  it('does not count bonus and commission twice', async () => {
    const result = await service.calculate({
      ...baseInput,
      bonusAnnual: '10000',
      commissionAnnual: '5000',
    });
    expect(result.grossAnnualCashIncome).toBe('115000.00');
    expect(taxEngine.lastComponents?.bonus.toFixed()).toBe('10000');
    expect(taxEngine.lastComponents?.commission.toFixed()).toBe('5000');
  });

  it('applies paid leave only to worked and commute time', async () => {
    const result = await service.calculate({
      ...baseInput,
      paidLeaveDays: '20',
      commuteDaysPerWeek: '5',
      dailyRoundTripCommuteMinutes: '60',
      commuteCostPerDay: '10',
    });
    expect(result.baseAnnualSalary).toBe('100000.00');
    expect(result.scheduledWorkingDays).toBe('260.0000');
    expect(result.actualWorkingDays).toBe('240.0000');
    expect(result.annualWorkingHours).toBe('1920.0000');
    expect(result.annualCommuteHours).toBe('240.0000');
    expect(result.annualCommuteCost).toBe('2400.00');
  });

  it('calculates employer value, total compensation, adjusted value, and both hourly values', async () => {
    const result = await service.calculate({
      ...baseInput,
      employerContributionPercent: '5',
      otherBenefitsAnnualValue: '10000',
      usableBenefitPercent: '50',
      workRelatedExpensesAnnual: '1000',
      expectedOvertimeHoursPerYear: '100',
    });
    expect(result.employerContributionAnnual).toBe('5000.00');
    expect(result.totalCompensationAnnual).toBe('115000.00');
    expect(result.netAnnualIncome).toBe('75000.00');
    expect(result.adjustedAnnualValue).toBe('84000.00');
    expect(result.totalCommittedTimeHours).toBe('2180.0000');
    expect(result.grossEffectiveHourlyValue).toBe('52.75');
    expect(result.netEffectiveHourlyValue).toBe('38.53');
  });

  it('rejects invalid schedules, commute, leave, and percentages', async () => {
    await expect(service.calculate({ ...baseInput, weeklyHours: '169' })).rejects.toMatchObject({
      field: 'weeklyHours',
    });
    await expect(
      service.calculate({ ...baseInput, commuteDaysPerWeek: '6' }),
    ).rejects.toMatchObject({ field: 'commuteDaysPerWeek' });
    await expect(service.calculate({ ...baseInput, paidLeaveDays: '261' })).rejects.toMatchObject({
      field: 'paidLeaveDays',
    });
    await expect(
      service.calculate({ ...baseInput, employerContributionPercent: '101' }),
    ).rejects.toMatchObject({
      field: 'employerContributionPercent',
    });
  });

  it('uses deterministic decimal arithmetic and rounds only in serialization', async () => {
    const result = await service.calculate({
      ...baseInput,
      salary: '0.123456789',
      salaryFrequency: 'hourly',
    });
    expect(result.baseAnnualSalary).toBe('256.79');
    expect(result.salaryEquivalents.hourly).toBe('0.12');
  });
});
