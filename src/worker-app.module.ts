import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';

import { PrismaModule } from './common/database/prisma.module';
import { environmentSchema } from './config/environment';
import { ExportProcessor } from './modules/exports/export.processor';
import { ExportsModule } from './modules/exports/exports.module';
import { JobsModule } from './modules/jobs/jobs.module';
import { MaintenanceProcessor } from './modules/jobs/maintenance.processor';
import { StorageModule } from './modules/storage/storage.module';
import { EmailModule } from './modules/email/email.module';
import { EmailProcessor } from './modules/email/email.processor';
import { CurrencyModule } from './modules/currency/currency.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validationSchema: environmentSchema }),
    LoggerModule.forRoot({ pinoHttp: { level: process.env.LOG_LEVEL ?? 'info' } }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          url: config.getOrThrow<string>('REDIS_URL'),
          connectTimeout: 5000,
          maxRetriesPerRequest: null,
        },
      }),
    }),
    PrismaModule,
    StorageModule,
    CurrencyModule,
    ExportsModule,
    JobsModule,
    EmailModule,
  ],
  providers: [ExportProcessor, MaintenanceProcessor, EmailProcessor],
})
export class WorkerAppModule {}
