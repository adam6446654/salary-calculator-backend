import { ConfigService } from '@nestjs/config';
import { ForbiddenException } from '@nestjs/common';

import { SavedCalculationsService } from './saved-calculations.service';
import { SavedComparisonsService } from './saved-comparisons.service';

const query = { page: 1, pageSize: 20, sortBy: 'updatedAt' as const, sortOrder: 'desc' as const };

describe('Saved work services', () => {
  it('preserves the original calculation snapshot while exposing a recalculated result', async () => {
    const saved = {
      id: 'calculation-1',
      userId: 'user-1',
      inputPayload: { baseSalary: '50000', taxYearId: 'tax-1' },
      resultPayload: { netAnnualIncome: '40000' },
      recalculatedResultPayload: null,
      recalculatedAt: null,
      taxRuleVersion: 1,
    };
    const prisma = {
      savedCalculation: {
        findUnique: jest.fn().mockResolvedValue(saved),
        update: jest.fn().mockImplementation(({ data }) => Promise.resolve({ ...saved, ...data })),
      },
    };
    const calculations = { calculate: jest.fn().mockResolvedValue({ netAnnualIncome: '41000' }) };
    const service = new SavedCalculationsService(prisma as never, calculations as never);

    const result = (await service.recalculate('user-1', saved.id)) as typeof saved;

    expect(calculations.calculate).toHaveBeenCalledWith(saved.inputPayload);
    expect(prisma.savedCalculation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ recalculatedResultPayload: { netAnnualIncome: '41000' } }),
      }),
    );
    expect(result.resultPayload).toEqual({ netAnnualIncome: '40000' });
  });

  it('paginates only the owner calculations and selects the latest display result', async () => {
    const prisma = {
      savedCalculation: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'calculation-1',
            resultPayload: { value: 'old' },
            recalculatedResultPayload: { value: 'new' },
          },
        ]),
        count: jest.fn().mockResolvedValue(1),
      },
      $transaction: jest.fn().mockImplementation((operations) => Promise.all(operations)),
    };
    const service = new SavedCalculationsService(prisma as never, {} as never);

    const result = await service.list('user-1', { ...query, search: 'offer' });

    expect(prisma.savedCalculation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'user-1', label: { contains: 'offer', mode: 'insensitive' } },
      }),
    );
    expect(result.items[0]).toEqual(
      expect.objectContaining({ displayResultPayload: { value: 'new' } }),
    );
  });

  it('rejects access to another user calculation before mutation', async () => {
    const prisma = {
      savedCalculation: {
        findUnique: jest.fn().mockResolvedValue({ id: 'calculation-1', userId: 'user-2' }),
        update: jest.fn(),
      },
    };
    const service = new SavedCalculationsService(prisma as never, {} as never);

    await expect(service.rename('user-1', 'calculation-1', 'Mine')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(prisma.savedCalculation.update).not.toHaveBeenCalled();
  });

  it('reports tax and exchange-rate staleness for saved comparisons', async () => {
    const oldRate = new Date(Date.now() - 25 * 60 * 60 * 1000);
    const saved = {
      id: 'comparison-1',
      userId: 'user-1',
      resultPayload: { delta: 'original' },
      recalculatedResultPayload: { delta: 'latest' },
      offerATaxYearId: 'tax-a',
      offerBTaxYearId: 'tax-b',
      offerATaxRuleVersion: 1,
      offerBTaxRuleVersion: 2,
      exchangeRateFetchedAt: oldRate,
    };
    const prisma = {
      savedComparison: { findUnique: jest.fn().mockResolvedValue(saved) },
      taxYear: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({ id: 'tax-a', ruleVersion: 2 })
          .mockResolvedValueOnce({ id: 'tax-b', ruleVersion: 2 }),
      },
    };
    const config = new ConfigService({ CURRENCY_RATE_STALE_HOURS: 24 });
    const service = new SavedComparisonsService(prisma as never, {} as never, config);

    const result = (await service.detail('user-1', saved.id)) as Record<string, unknown>;

    expect(result).toEqual(
      expect.objectContaining({
        staleTaxData: true,
        staleExchangeRate: true,
        displayResultPayload: { delta: 'latest' },
      }),
    );
  });

  it('recalculates a comparison from immutable offer inputs without replacing its original result', async () => {
    const saved = {
      id: 'comparison-1',
      userId: 'user-1',
      offerAInputPayload: { baseSalary: '1' },
      offerBInputPayload: { baseSalary: '2' },
      resultPayload: { winner: 'B' },
    };
    const prisma = {
      savedComparison: {
        findUnique: jest.fn().mockResolvedValue(saved),
        update: jest.fn().mockImplementation(({ data }) => Promise.resolve({ ...saved, ...data })),
      },
    };
    const comparisons = { compare: jest.fn().mockResolvedValue({ winner: 'A' }) };
    const service = new SavedComparisonsService(
      prisma as never,
      comparisons as never,
      new ConfigService(),
    );

    const result = (await service.recalculate('user-1', saved.id)) as typeof saved;

    expect(comparisons.compare).toHaveBeenCalledWith({
      offerA: saved.offerAInputPayload,
      offerB: saved.offerBInputPayload,
    });
    expect(result.resultPayload).toEqual({ winner: 'B' });
  });

  it('stores the oldest rate timestamp when a comparison uses multiple currency conversions', async () => {
    const prisma = {
      savedComparison: { create: jest.fn().mockResolvedValue({ id: 'comparison-1' }) },
    };
    const comparisons = {
      compare: jest.fn().mockResolvedValue({
        offerA: { taxRuleVersion: 1 },
        offerB: { taxRuleVersion: 2 },
        exchangeRates: [
          { fetchedAt: '2026-07-14T12:00:00.000Z' },
          { fetchedAt: '2026-07-14T10:00:00.000Z' },
        ],
      }),
    };
    const service = new SavedComparisonsService(
      prisma as never,
      comparisons as never,
      new ConfigService(),
    );
    const input = {
      offerA: { taxYearId: 'tax-a' },
      offerB: { taxYearId: 'tax-b' },
    } as never;

    await service.create('user-1', 'Three currencies', input);

    expect(prisma.savedComparison.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          exchangeRateFetchedAt: new Date('2026-07-14T10:00:00.000Z'),
        }),
      }),
    );
  });
});
