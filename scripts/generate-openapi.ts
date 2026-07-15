import { writeFile } from 'node:fs/promises';

import { NestFactory } from '@nestjs/core';

import { configureApplication, createOpenApiDocument } from '../src/bootstrap';
import { OpenApiAppModule } from './openapi-app';

async function main(): Promise<void> {
  const app = await NestFactory.create(OpenApiAppModule, {
    logger: ['error'],
    abortOnError: false,
  });
  configureApplication(app);
  await writeFile(
    'openapi.json',
    `${JSON.stringify(createOpenApiDocument(app), null, 2)}\n`,
    'utf8',
  );
  await app.close();
}

void main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
