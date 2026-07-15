import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { createHash } from 'node:crypto';

import type { EmailMessage } from './domain/email-provider';

export const EMAIL_PROVIDER = Symbol('EMAIL_PROVIDER');
export const EMAIL_QUEUE = 'email';

@Injectable()
export class EmailService {
  public constructor(@InjectQueue(EMAIL_QUEUE) private readonly queue: Queue) {}

  public verification(to: string, url: string, expiresIn: string): Promise<void> {
    return this.enqueue({
      to,
      subject: 'Verify your Salary Calculator account',
      text: `Verify your email using ${url}. This link expires ${expiresIn}. Ignore this email if you did not register.`,
      html: `<p>Verify your email:</p><p><a href="${url}">Verify email</a></p><p>This link expires ${expiresIn}. Ignore this email if you did not register.</p>`,
    });
  }

  public passwordReset(to: string, url: string): Promise<void> {
    return this.enqueue({
      to,
      subject: 'Reset your Salary Calculator password',
      text: `Reset your password using ${url}. This link expires in one hour. Ignore this email if you did not request it.`,
      html: `<p><a href="${url}">Reset password</a></p><p>This link expires in one hour. Ignore this email if you did not request it.</p>`,
    });
  }

  public shareLink(to: string, label: string, url: string, expiresAt: Date | null): Promise<void> {
    const expiry = expiresAt
      ? `It expires at ${expiresAt.toISOString()}.`
      : 'It has no automatic expiry.';
    return this.enqueue({
      to,
      subject: 'Your Salary Calculator result is ready to share',
      text: `${label}: ${url}. ${expiry} You can revoke this read-only link at any time. Review it for private information before sharing.`,
      html: `<p>${label}</p><p><a href="${url}">Open share link</a></p><p>${expiry} You can revoke this read-only link at any time.</p>`,
    });
  }

  private async enqueue(message: EmailMessage): Promise<void> {
    const idempotencyKey = createHash('sha256')
      .update(`${message.to}\0${message.subject}\0${message.text}`)
      .digest('hex');
    await this.queue.add(
      'send',
      { ...message, idempotencyKey },
      {
        jobId: `email-${idempotencyKey}`,
        attempts: 4,
        backoff: { type: 'exponential', delay: 2_000 },
        removeOnComplete: 1_000,
        removeOnFail: false,
      },
    );
  }
}
