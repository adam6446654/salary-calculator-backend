import { MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { BullModule } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';

import { PrismaModule } from './common/database/prisma.module';
import { ApiExceptionFilter } from './common/http/api-exception.filter';
import { CorrelationIdMiddleware } from './common/http/correlation-id.middleware';
import { environmentSchema } from './config/environment';
import { CalculationModule } from './modules/calculation/calculation.module';
import { ComparisonModule } from './modules/comparison/comparison.module';
import { HealthModule } from './modules/health/health.module';
import { TaxReferenceModule } from './modules/tax-reference/tax-reference.module';
import { AuthModule } from './modules/auth/auth.module';
import { SavedWorkModule } from './modules/saved-work/saved-work.module';
import { SharingModule } from './modules/sharing/sharing.module';
import { AdminModule } from './modules/admin/admin.module';
import { ExportsModule } from './modules/exports/exports.module';
import { JobsModule } from './modules/jobs/jobs.module';
import { UsersModule } from './modules/users/users.module';
import { JwtAuthGuard } from './common/auth/jwt-auth.guard';
import { RolesGuard } from './common/auth/roles.guard';
import { FeatureFlagsModule } from './modules/feature-flags/feature-flags.module';
import { ConsentModule } from './modules/consent/consent.module';
import { AiModule } from './modules/ai/ai.module';
import { ProvidersModule } from './modules/providers/providers.module';
import { DataSourcesModule } from './modules/data-sources/data-sources.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validationSchema: environmentSchema }),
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
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.LOG_LEVEL ?? 'info',
        redact: {
          paths: [
            'req.headers.authorization',
            'req.headers.cookie',
            'req.body.password',
            'req.body.currentPassword',
            'req.body.newPassword',
            'res.headers["set-cookie"]',
          ],
          censor: '[REDACTED]',
        },
        genReqId: (request) => String(request.headers['x-correlation-id']),
        customProps: (request) => {
          const authenticated = request as typeof request & { user?: { id?: string } };
          return {
            correlationId: String(request.headers['x-correlation-id']),
            userId: authenticated.user?.id,
          };
        },
      },
    }),
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'default', ttl: 60_000, limit: 300 }],
      getTracker: (request: Record<string, unknown>): Promise<string> => {
        const user = request.user;
        if (
          typeof user === 'object' &&
          user !== null &&
          'id' in user &&
          typeof user.id === 'string'
        ) {
          return Promise.resolve(`user:${user.id}`);
        }
        return Promise.resolve(`ip:${typeof request.ip === 'string' ? request.ip : 'unknown'}`);
      },
    }),
    PrismaModule,
    AuthModule,
    SavedWorkModule,
    SharingModule,
    AdminModule,
    FeatureFlagsModule,
    ConsentModule,
    AiModule,
    ProvidersModule,
    DataSourcesModule,
    ExportsModule,
    JobsModule,
    UsersModule,
    CalculationModule,
    ComparisonModule,
    TaxReferenceModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule implements NestModule {
  public configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware).forRoutes('*');
  }
}
