import type { PrismaService } from '../../common/database/prisma.service';
import type { CurrencyRateRefreshService } from '../currency/currency-rate-refresh.service';
import type { StorageProvider } from '../storage/domain/storage-provider';
import { MaintenanceProcessor } from './maintenance.processor';

describe('MaintenanceProcessor', () => {
  function setup() {
    const prisma = {
      $transaction: jest.fn(),
      refreshToken: { deleteMany: jest.fn() },
      emailVerificationToken: { deleteMany: jest.fn() },
      passwordResetToken: { deleteMany: jest.fn() },
      shareLink: { deleteMany: jest.fn() },
      export: { findMany: jest.fn(), updateMany: jest.fn() },
    };
    const storage = { delete: jest.fn() };
    const currency = { refresh: jest.fn() };
    const logger = { log: jest.fn(), error: jest.fn() };
    const processor = new MaintenanceProcessor(
      prisma as unknown as PrismaService,
      storage as unknown as StorageProvider,
      currency as unknown as CurrencyRateRefreshService,
      logger as never,
    );
    return { processor, prisma, storage, currency, logger };
  }

  it('refreshes currency through the provider adapter', async () => {
    const { processor, currency, logger } = setup();
    currency.refresh.mockResolvedValue({ pairs: 2, fetchedAt: new Date() });
    await processor.process({ name: 'refresh-currency' } as never);
    expect(currency.refresh).toHaveBeenCalledTimes(1);
    expect(logger.log).toHaveBeenCalledWith(
      expect.objectContaining({ jobName: 'refresh-currency' }),
      'background_job_completed',
    );
  });

  it('cleans all expiring security tokens in one transaction', async () => {
    const { processor, prisma } = setup();
    prisma.$transaction.mockResolvedValue([]);
    await processor.process({ name: 'cleanup-tokens' } as never);
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Array));
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalled();
    expect(prisma.emailVerificationToken.deleteMany).toHaveBeenCalled();
    expect(prisma.passwordResetToken.deleteMany).toHaveBeenCalled();
  });

  it('deletes expired export objects before marking records expired', async () => {
    const { processor, prisma, storage } = setup();
    prisma.export.findMany.mockResolvedValue([
      { storageKey: 'user/export.pdf' },
      { storageKey: null },
    ]);
    prisma.export.updateMany.mockResolvedValue({ count: 1 });
    storage.delete.mockResolvedValue(undefined);
    await processor.process({ name: 'cleanup-exports' } as never);
    expect(storage.delete).toHaveBeenCalledWith('user/export.pdf');
    expect(prisma.export.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'EXPIRED', storageKey: null } }),
    );
  });
});
