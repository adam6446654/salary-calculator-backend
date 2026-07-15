import {
  UnprocessableEntityException,
  ValidationPipe,
  VersioningType,
  type INestApplication,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import Decimal from 'decimal.js';
import request from 'supertest';

import { ApiExceptionFilter } from '../src/common/http/api-exception.filter';
import { CalculationController } from '../src/modules/calculation/calculation.controller';
import { CalculationService, TAX_ENGINE } from '../src/modules/calculation/calculation.service';
import type { TaxComponents, TaxResult } from '../src/modules/calculation/domain/calculation.types';
import { ComparisonController } from '../src/modules/comparison/comparison.controller';
import {
  ComparisonService,
  CURRENCY_CONVERTER,
} from '../src/modules/comparison/comparison.service';
import type {
  CurrencyConversion,
  CurrencyConverter,
} from '../src/modules/currency/domain/currency.types';
import type { TaxEngine } from '../src/modules/tax-engine/domain/tax.types';

class TestTax implements TaxEngine {
  public calculate(
    taxYearId: string,
    country: string,
    components: TaxComponents,
  ): Promise<TaxResult> {
    if (country !== 'XT' || taxYearId !== offer.taxYearId)
      throw new UnprocessableEntityException({
        code: 'TAX_YEAR_COUNTRY_MISMATCH',
        message: 'Tax year is not available for the selected country',
      });
    const taxableIncome = components.baseSalary.plus(components.bonus).plus(components.commission);
    return Promise.resolve({
      taxableIncome,
      estimatedIncomeTax: taxableIncome.times('0.2'),
      mandatoryDeductions: taxableIncome.times('0.05'),
      taxYearId,
      ruleVersion: 1,
      warnings: [],
    });
  }
}

class TestCurrency implements CurrencyConverter {
  public convert(amount: Decimal.Value, base: string, target: string): Promise<CurrencyConversion> {
    const rate = base === target ? new Decimal(1) : new Decimal(2);
    return Promise.resolve({
      amount: new Decimal(amount).times(rate),
      rate,
      baseCurrency: base,
      targetCurrency: target,
      source: base === target ? 'same-currency' : 'test',
      fetchedAt: new Date('2026-07-14T00:00:00Z'),
      stale: false,
      warnings: [],
    });
  }
}

const offer = {
  salary: '100000',
  salaryFrequency: 'annual',
  countryCode: 'XT',
  taxYearId: '11111111-1111-4111-8111-111111111111',
  currency: 'XTS',
  weeklyHours: '40',
  workingDaysPerWeek: '5',
  workingWeeksPerYear: '52',
  paidLeaveDays: '20',
};

describe('Public API (e2e without external providers)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [CalculationController, ComparisonController],
      providers: [
        CalculationService,
        ComparisonService,
        { provide: TAX_ENGINE, useClass: TestTax },
        { provide: CURRENCY_CONVERTER, useClass: TestCurrency },
      ],
    }).compile();
    app = module.createNestApplication();
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(
      new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
    );
    app.useGlobalFilters(new ApiExceptionFilter({ error: jest.fn() } as never));
    await app.init();
  });

  afterAll(async () => app.close());

  it('runs the complete guest single-offer HTTP flow', async () => {
    const response = await request(app.getHttpServer())
      .post('/v1/calculations')
      .send(offer)
      .expect(200);
    expect(response.body).toMatchObject({
      baseAnnualSalary: '100000.00',
      grossAnnualCashIncome: '100000.00',
      estimatedIncomeTaxAnnual: '20000.00',
      mandatoryDeductionsAnnual: '5000.00',
      netAnnualIncome: '75000.00',
      annualWorkingHours: '1920.0000',
    });
  });

  it('runs the guest two-offer comparison and returns structured reasons and break-even', async () => {
    const response = await request(app.getHttpServer())
      .post('/v1/comparisons')
      .send({ offerA: offer, offerB: { ...offer, salary: '80000' } })
      .expect(200);
    expect(response.body.deltas.adjustedAnnualValue).toBe('15000.00');
    expect(response.body.reasons[0].code).toBe('ADJUSTED_VALUE_HIGHER_A');
    expect(response.body.breakEven).toMatchObject({
      converged: true,
      targetOffer: 'B',
      salary: '100000.00',
    });
  });

  it('normalizes a cross-currency comparison through the currency adapter', async () => {
    const response = await request(app.getHttpServer())
      .post('/v1/comparisons')
      .send({
        offerA: offer,
        offerB: { ...offer, salary: '50000', currency: 'XTB' },
        comparisonCurrency: 'XTS',
      })
      .expect(200);

    expect(response.body).toMatchObject({
      comparisonCurrency: 'XTS',
      exchangeRate: {
        baseCurrency: 'XTB',
        targetCurrency: 'XTS',
        rate: '2.000000000000',
        source: 'test',
        stale: false,
      },
    });
    expect(response.body.deltas.adjustedAnnualValue).toBe('0.00');
    expect(response.body.reasons[0].code).toBe('OFFERS_EQUIVALENT');
  });

  it('rejects unknown fields and retains field-level validation', async () => {
    const unknown = await request(app.getHttpServer())
      .post('/v1/calculations')
      .send({ ...offer, injected: true })
      .expect(400);
    expect(unknown.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ message: expect.stringContaining('injected') }),
      ]),
    );
    const missing = await request(app.getHttpServer())
      .post('/v1/calculations')
      .send({ ...offer, salary: undefined })
      .expect(400);
    expect(missing.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'salary' })]),
    );
  });

  it.each([
    ['negative salary', { salary: '-1' }, 400],
    ['zero salary', { salary: '0' }, 422],
    ['invalid frequency', { salaryFrequency: 'fortnightly' }, 400],
    ['zero weekly hours', { weeklyHours: '0' }, 422],
    ['excess weekly hours', { weeklyHours: '169' }, 422],
    ['commute beyond schedule', { commuteDaysPerWeek: '6' }, 422],
    ['leave beyond schedule', { paidLeaveDays: '261' }, 422],
    ['invalid employer percentage', { employerContributionPercent: '101' }, 422],
    ['invalid benefit percentage', { usableBenefitPercent: '101' }, 422],
  ])('rejects %s', async (_label, invalid, expectedStatus) => {
    const response = await request(app.getHttpServer())
      .post('/v1/calculations')
      .send({ ...offer, ...invalid });

    expect(response.status).toBe(expectedStatus);
    expect(response.body).toEqual(
      expect.objectContaining({
        statusCode: expectedStatus,
        code: expect.any(String),
        correlationId: expect.any(String),
      }),
    );
  });

  it('rejects an invalid country and tax-year relationship', async () => {
    const response = await request(app.getHttpServer())
      .post('/v1/calculations')
      .send({ ...offer, countryCode: 'ZZ' })
      .expect(422);

    expect(response.body).toEqual(expect.objectContaining({ code: 'TAX_YEAR_COUNTRY_MISMATCH' }));
  });
});
