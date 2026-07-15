import type { PrismaService } from '../../common/database/prisma.service';
import type { StorageProvider } from '../storage/domain/storage-provider';
import type { ExportRendererService } from './export-renderer.service';
import { ExportProcessor } from './export.processor';

describe('ExportProcessor', () => {
  it('generates and stores an export and records a complete retry-safe state', async () => {
    const record = {
      id: 'export-id',
      userId: 'user-id',
      status: 'QUEUED',
      resourceType: 'CALCULATION',
      requestedFilename: 'offer',
      format: 'CSV',
      calculation: { resultPayload: { netAnnual: '100.00' } },
      comparison: null,
    };
    const prisma = {
      export: {
        findUnique: jest.fn().mockResolvedValue(record),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    const renderer = {
      render: jest
        .fn()
        .mockResolvedValue({ data: Buffer.from('csv'), extension: 'csv', contentType: 'text/csv' }),
    };
    const storage = {
      put: jest
        .fn()
        .mockResolvedValue({ key: 'user-id/export-id.csv', sizeBytes: 3, contentType: 'text/csv' }),
    };
    const logger = { log: jest.fn(), error: jest.fn() };
    const processor = new ExportProcessor(
      prisma as unknown as PrismaService,
      renderer as unknown as ExportRendererService,
      storage as unknown as StorageProvider,
      logger as never,
    );
    await processor.process({ data: { exportId: 'export-id' } } as never);
    expect(storage.put).toHaveBeenCalledWith(
      'user-id/export-id.csv',
      Buffer.from('csv'),
      'text/csv',
    );
    expect(prisma.export.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'COMPLETE' }) }),
    );
    expect(logger.log).toHaveBeenCalledWith(
      expect.objectContaining({ exportId: 'export-id' }),
      'background_job_completed',
    );
  });

  it('does nothing when a retry observes an already-complete export', async () => {
    const prisma = {
      export: {
        findUnique: jest.fn().mockResolvedValue({ status: 'COMPLETE' }),
        update: jest.fn(),
      },
    };
    const logger = { log: jest.fn(), error: jest.fn() };
    const processor = new ExportProcessor(
      prisma as unknown as PrismaService,
      {} as ExportRendererService,
      {} as StorageProvider,
      logger as never,
    );
    await processor.process({ data: { exportId: 'export-id' } } as never);
    expect(prisma.export.update).not.toHaveBeenCalled();
    expect(logger.log).toHaveBeenCalledWith(
      expect.objectContaining({ exportId: 'export-id' }),
      'background_job_idempotent_skip',
    );
  });
});
