import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';

import { EmailService, EMAIL_PROVIDER, EMAIL_QUEUE } from './email.service';
import { LocalEmailProvider } from './local-email.provider';
import { HttpEmailProvider } from './http-email.provider';
import type { EmailProvider } from './domain/email-provider';

@Module({
  imports: [BullModule.registerQueue({ name: EMAIL_QUEUE })],
  providers: [
    EmailService,
    LocalEmailProvider,
    {
      provide: EMAIL_PROVIDER,
      inject: [ConfigService, LocalEmailProvider],
      useFactory: (config: ConfigService, local: LocalEmailProvider): EmailProvider =>
        config.get<string>('EMAIL_PROVIDER', 'local') === 'http'
          ? new HttpEmailProvider(config)
          : local,
    },
  ],
  exports: [EmailService, EMAIL_PROVIDER],
})
export class EmailModule {}
