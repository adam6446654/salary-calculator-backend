import { ForbiddenException } from '@nestjs/common';

import { ExportsService } from './exports.service';

const now = new Date('2026-07-14T00:00:00Z');
const record = {
  id: '11111111-1111-4111-8111-111111111111',
  userId: 'user-1',
  resourceType: 'CALCULATION' as const,
  calculationId: '22222222-2222-4222-8222-222222222222',
  comparisonId: null,
  format: 'PDF' as const,
  status: 'QUEUED' as const,
  requestedFilename: 'offer',
  storageKey: 'private/user-1/internal-object-key',
  contentType: null,
  sizeBytes: null,
  errorCode: null,
  attempts: 0,
  expiresAt: new Date(now.getTime() + 60_000),
  completedAt: null,
  createdAt: now,
  updatedAt: now,
};

describe('ExportsService', () => {
  it('queues an owned resource and never exposes internal storage or account fields', async () => {
    const prisma = {
      savedCalculation: { findUnique: jest.fn().mockResolvedValue({ userId: 'user-1' }) },
      savedComparison: { findUnique: jest.fn() },
      export: { create: jest.fn().mockResolvedValue(record) },
    };
    const queue = { add: jest.fn().mockResolvedValue({}) };
    const service = new ExportsService(prisma as never, queue as never, {} as never);

    const result = await service.create(
      'user-1',
      'CALCULATION',
      record.calculationId,
      'PDF',
      '../unsafe offer',
    );

    expect(queue.add).toHaveBeenCalledWith(
      'generate',
      { exportId: record.id },
      expect.objectContaining({ attempts: 3, backoff: { type: 'exponential', delay: 2000 } }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        id: record.id,
        resourceId: record.calculationId,
        filename: record.requestedFilename,
      }),
    );
    expect(result).not.toHaveProperty('storageKey');
    expect(result).not.toHaveProperty('userId');
  });

  it('rejects access to another user export', async () => {
    const prisma = {
      export: { findUnique: jest.fn().mockResolvedValue({ ...record, userId: 'user-2' }) },
    };
    const service = new ExportsService(prisma as never, {} as never, {} as never);

    await expect(service.detail('user-1', record.id)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('sanitizes every item returned by export history', async () => {
    const prisma = { export: { findMany: jest.fn().mockResolvedValue([record]) } };
    const service = new ExportsService(prisma as never, {} as never, {} as never);

    const [result] = await service.list('user-1');

    expect(result).toBeDefined();
    expect(result).not.toHaveProperty('storageKey');
    expect(result).not.toHaveProperty('userId');
  });
});
