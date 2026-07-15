import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';

export const MAINTENANCE_QUEUE = 'maintenance';

@Injectable()
export class JobsService implements OnModuleInit {
  public constructor(@InjectQueue(MAINTENANCE_QUEUE) private readonly queue: Queue) {}

  public async onModuleInit(): Promise<void> {
    if (process.env.OPENAPI_GENERATION === 'true') return;
    const options = {
      attempts: 4,
      backoff: { type: 'exponential' as const, delay: 5_000 },
      removeOnComplete: 1_000,
      removeOnFail: false,
    };
    await Promise.all([
      this.queue.upsertJobScheduler(
        'cleanup-tokens',
        { pattern: '0 3 * * *' },
        { name: 'cleanup-tokens', data: {}, opts: options },
      ),
      this.queue.upsertJobScheduler(
        'cleanup-shares',
        { pattern: '15 3 * * *' },
        { name: 'cleanup-shares', data: {}, opts: options },
      ),
      this.queue.upsertJobScheduler(
        'cleanup-exports',
        { pattern: '30 3 * * *' },
        { name: 'cleanup-exports', data: {}, opts: options },
      ),
      this.queue.upsertJobScheduler(
        'refresh-currency',
        { pattern: '0 */6 * * *' },
        { name: 'refresh-currency', data: {}, opts: options },
      ),
    ]);
  }
}
