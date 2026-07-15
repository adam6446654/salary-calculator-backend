import { Inject } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { Logger } from 'nestjs-pino';

import { PrismaService } from '../../common/database/prisma.service';
import type { StorageProvider } from '../storage/domain/storage-provider';
import { STORAGE_PROVIDER } from '../storage/storage.module';
import { MAINTENANCE_QUEUE } from './jobs.service';
import { CurrencyRateRefreshService } from '../currency/currency-rate-refresh.service';

@Processor(MAINTENANCE_QUEUE)
export class MaintenanceProcessor extends WorkerHost {
  public constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    private readonly currency: CurrencyRateRefreshService,
    private readonly logger: Logger,
  ) {
    super();
  }

  public async process(job: Job): Promise<void> {
    const context = { queue: MAINTENANCE_QUEUE, jobName: job.name, jobId: job.id };
    this.logger.log(context, 'background_job_started');
    try {
      await this.processJob(job);
      this.logger.log(context, 'background_job_completed');
    } catch (error) {
      this.logger.error({ ...context, err: error }, 'background_job_failed');
      throw error;
    }
  }

  private async processJob(job: Job): Promise<void> {
    const now = new Date();
    if (job.name === 'refresh-currency') {
      await this.currency.refresh();
      return;
    }
    if (job.name === 'cleanup-tokens') {
      await this.prisma.$transaction([
        this.prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: now } } }),
        this.prisma.emailVerificationToken.deleteMany({ where: { expiresAt: { lt: now } } }),
        this.prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: now } } }),
      ]);
      return;
    }
    if (job.name === 'cleanup-shares') {
      await this.prisma.shareLink.deleteMany({
        where: {
          OR: [
            { expiresAt: { lt: now } },
            { revokedAt: { lt: new Date(now.getTime() - 7 * 86_400_000) } },
          ],
        },
      });
      return;
    }
    if (job.name === 'cleanup-exports') {
      const expired = await this.prisma.export.findMany({
        where: { expiresAt: { lt: now }, storageKey: { not: null } },
      });
      for (const item of expired) if (item.storageKey) await this.storage.delete(item.storageKey);
      await this.prisma.export.updateMany({
        where: { expiresAt: { lt: now }, status: { not: 'EXPIRED' } },
        data: { status: 'EXPIRED', storageKey: null },
      });
    }
  }
}
