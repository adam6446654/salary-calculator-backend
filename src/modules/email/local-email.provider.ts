import { Injectable } from '@nestjs/common';
import { Logger } from 'nestjs-pino';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import type { EmailMessage, EmailProvider } from './domain/email-provider';

@Injectable()
export class LocalEmailProvider implements EmailProvider {
  private readonly previewRoot: string;

  public constructor(
    private readonly logger: Logger,
    config: ConfigService,
  ) {
    this.previewRoot = resolve(config.get<string>('LOCAL_EMAIL_PREVIEW_PATH', './email-previews'));
  }

  public async send(message: EmailMessage): Promise<void> {
    await mkdir(this.previewRoot, { recursive: true });
    const key =
      message.idempotencyKey ??
      createHash('sha256')
        .update(`${message.to}\0${message.subject}\0${message.text}`)
        .digest('hex');
    const path = resolve(this.previewRoot, `${key}.json`);
    try {
      await writeFile(path, `${JSON.stringify(message, null, 2)}\n`, {
        encoding: 'utf8',
        mode: 0o600,
        flag: 'wx',
      });
      this.logger.log({ idempotencyKey: key, previewPath: path }, 'local_email_preview_created');
    } catch (error) {
      if (this.isAlreadyExists(error)) {
        this.logger.log({ idempotencyKey: key }, 'local_email_preview_idempotent_skip');
        return;
      }
      throw error;
    }
  }

  private isAlreadyExists(error: unknown): boolean {
    return (
      typeof error === 'object' && error !== null && 'code' in error && error.code === 'EEXIST'
    );
  }
}
