import { Inject } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { Logger } from 'nestjs-pino';

import type { EmailMessage, EmailProvider } from './domain/email-provider';
import { EMAIL_PROVIDER, EMAIL_QUEUE } from './email.service';

@Processor(EMAIL_QUEUE)
export class EmailProcessor extends WorkerHost {
  public constructor(
    @Inject(EMAIL_PROVIDER) private readonly provider: EmailProvider,
    private readonly logger: Logger,
  ) {
    super();
  }

  public async process(job: Job<EmailMessage>): Promise<void> {
    const context = {
      queue: EMAIL_QUEUE,
      jobName: job.name,
      jobId: job.id,
      idempotencyKey: job.data.idempotencyKey,
    };
    this.logger.log(context, 'background_job_started');
    try {
      await this.provider.send(job.data);
      this.logger.log(context, 'background_job_completed');
    } catch (error) {
      this.logger.error({ ...context, err: error }, 'background_job_failed');
      throw error;
    }
  }
}
