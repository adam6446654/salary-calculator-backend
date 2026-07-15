import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { ConfigService } from '@nestjs/config';
import type { Readable } from 'node:stream';

import type { StorageProvider, StoredObject } from './domain/storage-provider';

export class S3StorageProvider implements StorageProvider {
  private readonly client: S3Client;
  private readonly bucket: string;

  public constructor(config: ConfigService) {
    this.bucket = config.getOrThrow<string>('S3_BUCKET_NAME');
    this.client = new S3Client({
      region: config.getOrThrow<string>('S3_REGION'),
      endpoint: config.get<string>('S3_ENDPOINT') || undefined,
      forcePathStyle: Boolean(config.get<string>('S3_ENDPOINT')),
      credentials:
        config.get<string>('S3_ACCESS_KEY_ID') && config.get<string>('S3_SECRET_ACCESS_KEY')
          ? {
              accessKeyId: config.getOrThrow<string>('S3_ACCESS_KEY_ID'),
              secretAccessKey: config.getOrThrow<string>('S3_SECRET_ACCESS_KEY'),
            }
          : undefined,
    });
  }

  public async put(key: string, data: Buffer, contentType: string): Promise<StoredObject> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: data,
        ContentType: contentType,
        ServerSideEncryption: 'AES256',
      }),
    );
    return { key, sizeBytes: data.byteLength, contentType };
  }

  public async read(key: string): Promise<Readable> {
    const result = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    if (!result.Body || typeof result.Body !== 'object' || !('pipe' in result.Body)) {
      throw new Error('Object storage returned no readable body');
    }
    return result.Body;
  }

  public async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}
