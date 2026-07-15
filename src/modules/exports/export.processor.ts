import { Inject } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { Logger } from 'nestjs-pino';

import { PrismaService } from '../../common/database/prisma.service';
import type { StorageProvider } from '../storage/domain/storage-provider';
import { STORAGE_PROVIDER } from '../storage/storage.module';
import { ExportRendererService } from './export-renderer.service';
import { EXPORT_QUEUE } from './exports.service';

@Processor(EXPORT_QUEUE)
export class ExportProcessor extends WorkerHost {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly renderer: ExportRendererService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    private readonly logger: Logger,
  ) {
    super();
  }

  public async process(job: Job<{ exportId: string }>): Promise<void> {
    const context = {
      queue: EXPORT_QUEUE,
      jobName: job.name,
      jobId: job.id,
      exportId: job.data.exportId,
    };
    this.logger.log(context, 'background_job_started');
    const record = await this.prisma.export.findUnique({
      where: { id: job.data.exportId },
      include: { calculation: true, comparison: true },
    });
    if (!record || record.status === 'COMPLETE') {
      this.logger.log(context, 'background_job_idempotent_skip');
      return;
    }
    await this.prisma.export.update({
      where: { id: record.id },
      data: { status: 'PROCESSING', attempts: { increment: 1 }, errorCode: null },
    });
    try {
      const resource =
        record.resourceType === 'CALCULATION' ? record.calculation : record.comparison;
      if (!resource) throw new Error('resource missing');
      const rendered = await this.renderer.render(
        record.format,
        record.requestedFilename ?? 'Salary result',
        resource.recalculatedResultPayload ?? resource.resultPayload,
      );
      const key = `${record.userId}/${record.id}.${rendered.extension}`;
      const stored = await this.storage.put(key, rendered.data, rendered.contentType);
      await this.prisma.export.update({
        where: { id: record.id },
        data: {
          status: 'COMPLETE',
          storageKey: stored.key,
          contentType: stored.contentType,
          sizeBytes: stored.sizeBytes,
          completedAt: new Date(),
        },
      });
      this.logger.log(context, 'background_job_completed');
    } catch (error) {
      await this.prisma.export.update({
        where: { id: record.id },
        data: { status: 'FAILED', errorCode: 'EXPORT_GENERATION_FAILED' },
      });
      this.logger.error({ ...context, err: error }, 'background_job_failed');
      throw error;
    }
  }
}
