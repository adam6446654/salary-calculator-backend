import {
  ConflictException,
  ForbiddenException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { AdminService } from './admin.service';

describe('AdminService', () => {
  const context = { actorId: 'admin-1', correlationId: 'correlation-1' };

  it('prevents an administrator from disabling their own account', async () => {
    const prisma = { user: { findUnique: jest.fn(), update: jest.fn() } };
    const service = new AdminService(prisma as never, {} as never, {} as never);

    await expect(
      service.manageUser('admin-1', 'admin-1', { status: 'DISABLED' }, 'correlation-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('disables a user, invalidates refresh tokens, and records a bounded audit event', async () => {
    const before = { id: 'user-1', email: 'user@example.test', role: 'USER', status: 'ACTIVE' };
    const after = { ...before, status: 'DISABLED' };
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue(before),
        update: jest.fn().mockResolvedValue(after),
      },
      refreshToken: { updateMany: jest.fn().mockResolvedValue({ count: 2 }) },
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const service = new AdminService(prisma as never, audit as never, {} as never);

    await service.manageUser('user-1', 'admin-1', { status: 'DISABLED' }, 'correlation-1');

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ disabledById: 'admin-1', tokenVersion: { increment: 1 } }),
      }),
    );
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1', revokedAt: null } }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'USER_MANAGED', actorId: 'admin-1' }),
    );
  });

  it('keeps published tax datasets immutable', async () => {
    const prisma = {
      taxYear: {
        findUnique: jest.fn().mockResolvedValue({ id: 'tax-1', status: 'PUBLISHED' }),
      },
      taxBracket: { findUnique: jest.fn() },
    };
    const service = new AdminService(prisma as never, {} as never, {} as never);

    await expect(service.updateTaxYear('tax-1', { year: 2027 }, context)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('refuses publication when brackets or official provenance are incomplete', async () => {
    const year = {
      id: 'tax-1',
      status: 'DRAFT',
      countryCode: 'US',
      year: 2026,
      requireContiguousBrackets: true,
      officialSourceUrl: null,
    };
    const prisma = {
      taxYear: { findUnique: jest.fn().mockResolvedValue(year), update: jest.fn() },
      taxBracket: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const validator = {
      validateBrackets: jest.fn().mockReturnValue(['At least one bracket is required']),
    };
    const service = new AdminService(prisma as never, {} as never, validator);

    await expect(service.changeDatasetStatus('tax-1', 'PUBLISHED', context)).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
    expect(prisma.taxYear.update).not.toHaveBeenCalled();
  });

  it('publishes a valid dataset and records provenance in the audit event', async () => {
    const year = {
      id: 'tax-1',
      status: 'DRAFT',
      countryCode: 'US',
      year: 2026,
      requireContiguousBrackets: true,
      officialSourceUrl: 'https://example.test/tax',
      publishedAt: null,
    };
    const published = { ...year, status: 'PUBLISHED' };
    const prisma = {
      taxYear: {
        findUnique: jest.fn().mockResolvedValue(year),
        update: jest.fn().mockResolvedValue(published),
      },
      taxBracket: {
        findMany: jest.fn().mockResolvedValue([
          {
            lowerBound: { toString: () => '0' },
            upperBound: null,
            ratePercent: { toString: () => '10' },
            sortOrder: 0,
          },
        ]),
      },
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const validator = { validateBrackets: jest.fn().mockReturnValue([]) };
    const service = new AdminService(prisma as never, audit as never, validator);

    await service.changeDatasetStatus('tax-1', 'PUBLISHED', context);

    expect(prisma.taxYear.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'PUBLISHED' }) }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'TAX_DATASET_PUBLISHED',
        countryCode: 'US',
        taxYear: 2026,
      }),
    );
  });

  it('validates deduction percentage range and persists explicit ordering', async () => {
    const year = { id: 'tax-1', status: 'DRAFT', countryCode: 'US', year: 2026 };
    const prisma = {
      taxYear: { findUnique: jest.fn().mockResolvedValue(year) },
      deductionRule: {
        create: jest.fn().mockResolvedValue({ id: 'deduction-1', sortOrder: 3 }),
      },
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const service = new AdminService(prisma as never, audit as never, {} as never);

    await expect(
      service.addDeduction(
        'tax-1',
        {
          name: 'Invalid',
          kind: 'PERCENTAGE',
          ratePercent: '101',
          taxableBasis: 'BASE_SALARY',
        },
        context,
      ),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'DEDUCTION_CONFIGURATION_INVALID' }),
    });
    expect(prisma.deductionRule.create).not.toHaveBeenCalled();

    await service.addDeduction(
      'tax-1',
      {
        name: 'Social contribution',
        kind: 'PERCENTAGE',
        ratePercent: '5',
        taxableBasis: 'BASE_SALARY',
        sortOrder: 3,
      },
      context,
    );
    expect(prisma.deductionRule.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ sortOrder: 3 }) }),
    );
  });

  it('returns paginated audit history with normalized filters', async () => {
    const prisma = {
      auditLog: {
        findMany: jest.fn().mockResolvedValue([{ id: 'audit-1' }]),
        count: jest.fn().mockResolvedValue(1),
      },
      $transaction: jest.fn().mockImplementation((operations) => Promise.all(operations)),
    };
    const service = new AdminService(prisma as never, {} as never, {} as never);

    await expect(
      service.auditLogs(2, 25, { countryCode: 'us', action: 'COUNTRY_UPDATED' }),
    ).resolves.toEqual({ items: [{ id: 'audit-1' }], total: 1, page: 2, pageSize: 25 });
    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ countryCode: 'US', action: 'COUNTRY_UPDATED' }),
        skip: 25,
        take: 25,
      }),
    );
  });
});
