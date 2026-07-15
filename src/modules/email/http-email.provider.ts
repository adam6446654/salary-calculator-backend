import type { ConfigService } from '@nestjs/config';

import type { EmailMessage, EmailProvider } from './domain/email-provider';

export class HttpEmailProvider implements EmailProvider {
  private readonly url: string;
  private readonly apiKey: string;
  private readonly from: string;

  public constructor(config: ConfigService) {
    this.url = config.getOrThrow<string>('EMAIL_PROVIDER_URL');
    this.apiKey = config.getOrThrow<string>('EMAIL_PROVIDER_API_KEY');
    this.from = config.getOrThrow<string>('EMAIL_FROM');
  }

  public async send(message: EmailMessage): Promise<void> {
    const response = await fetch(this.url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        'content-type': 'application/json',
        ...(message.idempotencyKey ? { 'idempotency-key': message.idempotencyKey } : {}),
      },
      body: JSON.stringify({ from: this.from, ...message }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Email provider returned HTTP ${response.status}`);
  }
}
