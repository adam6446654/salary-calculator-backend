import { NestFactory } from '@nestjs/core';

import { configureApplication, createOpenApiDocument } from '../src/bootstrap';
import { OpenApiAppModule } from './openapi-app';

async function main(): Promise<void> {
  const app = await NestFactory.create(OpenApiAppModule, {
    logger: ['error'],
    abortOnError: false,
  });
  configureApplication(app);
  const document = createOpenApiDocument(app);
  const requiredFragments = [
    '/calculations',
    '/comparisons',
    '/auth',
    '/saved-calculations',
    '/saved-comparisons',
    '/share-links',
    '/shared',
    '/exports',
    '/admin',
    '/health',
    '/ready',
    '/features',
    '/feature-flags',
    '/consent',
    '/consent-versions',
    '/providers',
    '/data-sources',
  ];
  const paths = Object.keys(document.paths);
  const missing = requiredFragments.filter(
    (fragment) => !paths.some((path) => path.includes(fragment)),
  );
  const calculationResponse = document.paths['/v1/calculations']?.post?.responses['200'];
  const comparisonResponse = document.paths['/v1/comparisons']?.post?.responses['200'];
  const hasCoreSchemas =
    document.components?.schemas?.CalculationResultDto !== undefined &&
    document.components.schemas.ComparisonResultDto !== undefined &&
    document.components.schemas.ApiError !== undefined;
  const emptyObjectSchemas = Object.entries(document.components?.schemas ?? {})
    .filter(([, schema]) => {
      if ('$ref' in schema) return false;
      return (
        schema.type === 'object' &&
        !schema.allOf &&
        !schema.oneOf &&
        Object.keys(schema.properties ?? {}).length === 0
      );
    })
    .map(([name]) => name);
  const undocumentedSuccessResponses: string[] = [];
  for (const [path, pathItem] of Object.entries(document.paths)) {
    for (const method of ['get', 'post', 'put', 'patch', 'delete'] as const) {
      const operation = pathItem?.[method];
      if (!operation) continue;
      const success = Object.entries(operation.responses).find(([status]) =>
        /^2\d\d$/.test(status),
      );
      if (!success || !success[1]) {
        undocumentedSuccessResponses.push(`${method.toUpperCase()} ${path}: no 2xx response`);
        continue;
      }
      const [status, response] = success;
      if (status === '204' || '$ref' in response) continue;
      const documentedBody = Object.values(response.content ?? {}).some((media) => media.schema);
      if (!documentedBody)
        undocumentedSuccessResponses.push(
          `${method.toUpperCase()} ${path}: ${status} response has no body schema`,
        );
    }
  }
  await app.close();
  if (missing.length)
    throw new Error(`OpenAPI missing required route groups: ${missing.join(', ')}`);
  if (!calculationResponse || !comparisonResponse || !hasCoreSchemas) {
    throw new Error('OpenAPI is missing core calculation, comparison, or error response schemas');
  }
  if (emptyObjectSchemas.length) {
    throw new Error(`OpenAPI contains empty object schemas: ${emptyObjectSchemas.join(', ')}`);
  }
  if (undocumentedSuccessResponses.length) {
    throw new Error(
      `OpenAPI success responses are incomplete:\n${undocumentedSuccessResponses.join('\n')}`,
    );
  }
}

void main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
