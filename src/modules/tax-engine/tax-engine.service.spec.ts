import Decimal from 'decimal.js';

import type { TaxDataset, TaxDatasetRepository } from './domain/tax.types';
import { InvalidTaxDatasetError } from './tax-errors';
import { TaxDatasetValidator } from './tax-dataset-validator';
import { TaxEngineService } from './tax-engine.service';

const dataset: TaxDataset = {
  id: 'tax-year',
  countryCode: 'TS',
  currency: 'TST',
  ruleVersion: 2,
  status: 'PUBLISHED',
  requireContiguousBrackets: true,
  taxability: {
    baseSalary: true,
    bonus: true,
    commission: false,
    employerContribution: false,
    benefits: false,
  },
  brackets: [
    { lowerBound: '0', upperBound: '10000', ratePercent: '10', sortOrder: 0 },
    { lowerBound: '10000', upperBound: '50000', ratePercent: '20', sortOrder: 1 },
    { lowerBound: '50000', upperBound: null, ratePercent: '30', sortOrder: 2 },
  ],
  deductions: [
    {
      name: 'Social',
      kind: 'PERCENTAGE',
      ratePercent: '5',
      capAmount: '3000',
      taxableBasis: 'GROSS_TAXABLE_INCOME',
      active: true,
    },
    {
      name: 'Flat levy',
      kind: 'FLAT',
      flatAmount: '100',
      taxableBasis: 'BASE_SALARY',
      active: true,
    },
  ],
};

describe('TaxEngineService', () => {
  it('calculates marginal bands, taxability, percentage/flat deductions, and caps', async () => {
    const repository: TaxDatasetRepository = { findPublishedById: async () => dataset };
    const service = new TaxEngineService(repository, new TaxDatasetValidator());
    const result = await service.calculate('tax-year', 'TS', {
      baseSalary: new Decimal(60000),
      bonus: new Decimal(10000),
      commission: new Decimal(9999),
      employerContribution: new Decimal(5000),
      benefits: new Decimal(1000),
    });
    expect(result.taxableIncome.toFixed()).toBe('70000');
    expect(result.estimatedIncomeTax.toFixed()).toBe('15000');
    expect(result.mandatoryDeductions.toFixed()).toBe('3100');
  });

  it.each([
    ['10000', '1000'],
    ['50000', '9000'],
    ['50000.01', '9000.003'],
  ])('handles the %s tax-band boundary', async (income, expected) => {
    const repository: TaxDatasetRepository = { findPublishedById: async () => dataset };
    const service = new TaxEngineService(repository, new TaxDatasetValidator());
    const result = await service.calculate('tax-year', 'TS', {
      baseSalary: new Decimal(income),
      bonus: new Decimal(0),
      commission: new Decimal(0),
      employerContribution: new Decimal(0),
      benefits: new Decimal(0),
    });
    expect(result.estimatedIncomeTax.toFixed()).toBe(expected);
  });

  it('rejects gaps, overlaps, invalid rates, and misplaced open brackets', () => {
    const validator = new TaxDatasetValidator();
    const issues = validator.validateBrackets([
      { lowerBound: '0', upperBound: '100', ratePercent: '101', sortOrder: 0 },
      { lowerBound: '90', upperBound: null, ratePercent: '20', sortOrder: 1 },
      { lowerBound: '200', upperBound: '300', ratePercent: '30', sortOrder: 2 },
    ]);
    expect(issues).toEqual(
      expect.arrayContaining([
        'Bracket 1 rate must be between 0 and 100',
        'Brackets 1 and 2 overlap',
        'Only the final bracket may be open-ended',
      ]),
    );
  });

  it('fails closed when stored tax data is invalid', async () => {
    const repository: TaxDatasetRepository = {
      findPublishedById: async () => ({ ...dataset, brackets: [] }),
    };
    const service = new TaxEngineService(repository, new TaxDatasetValidator());
    await expect(
      service.calculate('tax-year', 'TS', {
        baseSalary: new Decimal(1),
        bonus: new Decimal(0),
        commission: new Decimal(0),
        employerContribution: new Decimal(0),
        benefits: new Decimal(0),
      }),
    ).rejects.toBeInstanceOf(InvalidTaxDatasetError);
  });
});
