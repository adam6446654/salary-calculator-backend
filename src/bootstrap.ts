import type { INestApplication } from '@nestjs/common';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { json, urlencoded } from 'express';

export function configureApplication(app: INestApplication): void {
  app.enableShutdownHooks();
  app.use(helmet());
  app.use(cookieParser());
  app.use(json({ limit: '100kb' }));
  app.use(urlencoded({ extended: false, limit: '100kb' }));
  app.enableCors({
    origin: (process.env.CORS_ORIGINS ?? '').split(',').map((origin) => origin.trim()),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['content-type', 'authorization', 'x-correlation-id'],
  });
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
      stopAtFirstError: false,
    }),
  );
}

export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Salary Calculator & Offer Comparison API')
    .setDescription(
      'Deterministic salary, tax, currency, persistence, sharing, export, and administration API',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .addCookieAuth('refresh_token')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  document.components ??= {};
  document.components.schemas ??= {};
  document.components.schemas.ApiError = {
    type: 'object',
    required: ['statusCode', 'code', 'message', 'correlationId', 'path', 'timestamp'],
    properties: {
      statusCode: { type: 'integer' },
      code: { type: 'string' },
      message: { type: 'string' },
      correlationId: { type: 'string' },
      path: { type: 'string' },
      timestamp: { type: 'string', format: 'date-time' },
      errors: {
        type: 'array',
        items: {
          type: 'object',
          properties: { field: { type: 'string' }, message: { type: 'string' } },
        },
      },
    },
  };
  const methods = ['get', 'post', 'put', 'patch', 'delete'] as const;
  for (const path of Object.values(document.paths)) {
    for (const method of methods) {
      const operation = path?.[method];
      if (!operation) continue;
      const errors: Array<[string, string]> = [
        ['400', 'Request validation failed'],
        ['401', 'Authentication failed'],
        ['403', 'Authorization failed'],
        ['404', 'Resource not found'],
        ['422', 'Business rule violation'],
        ['429', 'Rate limit exceeded'],
        ['500', 'Unexpected internal error'],
      ];
      for (const [status, description] of errors) {
        operation.responses[status] ??= {
          description,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/ApiError' } },
          },
        };
      }
    }
  }
  return document;
}
