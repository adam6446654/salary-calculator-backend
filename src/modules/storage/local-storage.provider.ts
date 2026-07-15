import { createReadStream } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Readable } from 'node:stream';

import type { StorageProvider, StoredObject } from './domain/storage-provider';

@Injectable()
export class LocalStorageProvider implements StorageProvider {
  private readonly root: string;

  public constructor(config: ConfigService) {
    this.root = resolve(config.get<string>('LOCAL_STORAGE_PATH', './exports'));
  }

  public async put(key: string, data: Buffer, contentType: string): Promise<StoredObject> {
    const path = this.safePath(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data, { flag: 'w' });
    return { key, sizeBytes: data.byteLength, contentType };
  }

  public read(key: string): Promise<Readable> {
    return Promise.resolve(createReadStream(this.safePath(key)));
  }

  public async delete(key: string): Promise<void> {
    await rm(this.safePath(key), { force: true });
  }

  private safePath(key: string): string {
    const path = resolve(this.root, key);
    if (path !== this.root && !path.startsWith(`${this.root}${sep}`))
      throw new Error('Unsafe storage key');
    return path;
  }
}
