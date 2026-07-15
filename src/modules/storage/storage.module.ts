import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { StorageProvider } from './domain/storage-provider';
import { LocalStorageProvider } from './local-storage.provider';
import { S3StorageProvider } from './s3-storage.provider';

export const STORAGE_PROVIDER = Symbol('STORAGE_PROVIDER');

@Module({
  providers: [
    LocalStorageProvider,
    {
      provide: STORAGE_PROVIDER,
      inject: [ConfigService, LocalStorageProvider],
      useFactory: (config: ConfigService, local: LocalStorageProvider): StorageProvider =>
        config.get<string>('STORAGE_PROVIDER', 'local') === 's3'
          ? new S3StorageProvider(config)
          : local,
    },
  ],
  exports: [STORAGE_PROVIDER],
})
export class StorageModule {}
