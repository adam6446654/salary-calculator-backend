import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { configureApplication, createOpenApiDocument } from '../src/bootstrap';
import { OpenApiAppModule } from '../scripts/openapi-app';

describe('OpenAPI contract integration', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await NestFactory.create(OpenApiAppModule, { logger: false });
    configureApplication(app);
  });

  afterAll(async () => app.close());

  it('contains every public, account, persistence, export, and admin route group', () => {
    const paths = Object.keys(createOpenApiDocument(app).paths);
    for (const fragment of [
      '/calculations',
      '/comparisons',
      '/tax-reference',
      '/currency',
      '/auth',
      '/users/me',
      '/saved-calculations',
      '/saved-comparisons',
      '/share-links',
      '/shared',
      '/exports',
      '/admin/countries',
      '/admin/tax-years',
      '/admin/tax-brackets',
      '/admin/deduction-rules',
      '/admin/tax-imports',
      '/admin/audit-logs',
      '/admin/users',
      '/health',
      '/ready',
      '/features',
      '/admin/platform/feature-flags',
      '/consent',
      '/admin/platform/consent-versions',
      '/admin/platform/providers',
      '/data-sources',
      '/admin/platform/data-sources',
    ]) {
      expect(paths.some((path) => path.includes(fragment))).toBe(true);
    }
  });

  it('documents a success response body for every non-empty operation', () => {
    const document = createOpenApiDocument(app);
    for (const [path, pathItem] of Object.entries(document.paths)) {
      for (const method of ['get', 'post', 'put', 'patch', 'delete'] as const) {
        const operation = pathItem?.[method];
        if (!operation) continue;
        const success = Object.entries(operation.responses).find(([status]) =>
          /^2\d\d$/.test(status),
        );
        if (!success || !success[1])
          throw new Error(`${method.toUpperCase()} ${path} has no 2xx response`);
        const [status, response] = success;
        if (status === '204' || '$ref' in response) continue;
        expect(
          Object.values(response.content ?? {}).some((media) => media.schema !== undefined),
        ).toBe(true);
      }
    }
  });

  it('contains no empty object component schemas', () => {
    const schemas = createOpenApiDocument(app).components?.schemas ?? {};
    for (const [name, schema] of Object.entries(schemas)) {
      if ('$ref' in schema || schema.type !== 'object' || schema.allOf || schema.oneOf) continue;
      const propertyCount = Object.keys(schema.properties ?? {}).length;
      if (propertyCount === 0) throw new Error(`OpenAPI component ${name} has no properties`);
    }
  });
});
