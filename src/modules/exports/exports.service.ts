import { Inject, Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import type { Export, ExportFormat, SavedResourceType } from '@prisma/client';
import type { Queue } from 'bullmq';
import sanitizeFilename from 'sanitize-filename';

import { PrismaService } from '../../common/database/prisma.service';
import type { StorageProvider } from '../storage/domain/storage-provider';
import { STORAGE_PROVIDER } from '../storage/storage.module';

export const EXPORT_QUEUE = 'exports';

export interface ExportView {
  id: string;
  resourceType: SavedResourceType;
  resourceId: string | null;
  format: ExportFormat;
  status: Export['status'];
  filename: string | null;
  contentType: string | null;
  sizeBytes: number | null;
  errorCode: string | null;
  attempts: number;
  expiresAt: Date;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class ExportsService {
  public constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(EXPORT_QUEUE) private readonly queue: Queue,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  public async create(
    userId: string,
    type: SavedResourceType,
    resourceId: string,
    format: ExportFormat,
    requested?: string,
  ): Promise<ExportView> {
    await this.assertResource(userId, type, resourceId);
    const filename =
      sanitizeFilename(requested?.trim() || `${type.toLowerCase()}-result`).slice(0, 120) ||
      'salary-result';
    const record = await this.prisma.export.create({
      data: {
        userId,
        resourceType: type,
        calculationId: type === 'CALCULATION' ? resourceId : null,
        comparisonId: type === 'COMPARISON' ? resourceId : null,
        format,
        requestedFilename: filename,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });
    await this.queue.add(
      'generate',
      { exportId: record.id },
      {
        jobId: `export-${record.id}`,
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 1000,
        removeOnFail: false,
      },
    );
    return this.toView(record);
  }

  public async detail(userId: string, id: string): Promise<ExportView> {
    return this.toView(await this.ownerExport(userId, id));
  }

  public async list(userId: string): Promise<ExportView[]> {
    const records = await this.prisma.export.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return records.map((record) => this.toView(record));
  }

  public async retry(userId: string, id: string): Promise<ExportView> {
    const record = await this.ownerExport(userId, id);
    if (record.status !== 'FAILED') {
      throw new ForbiddenException({
        code: 'EXPORT_RETRY_INVALID_STATE',
        message: 'Only failed exports can be retried',
      });
    }
    const updated = await this.prisma.export.update({
      where: { id },
      data: {
        status: 'QUEUED',
        errorCode: null,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });
    await this.queue.add(
      'generate',
      { exportId: id },
      {
        jobId: `export-${id}-retry-${record.attempts + 1}`,
        attempts: 3,
        backoff: { type: 'exponential', delay: 2_000 },
        removeOnComplete: 1_000,
        removeOnFail: false,
      },
    );
    return this.toView(updated);
  }

  public async download(
    userId: string,
    id: string,
  ): Promise<{ stream: NodeJS.ReadableStream; filename: string; contentType: string }> {
    const record = await this.ownerExport(userId, id);
    if (
      record.status !== 'COMPLETE' ||
      !record.storageKey ||
      !record.contentType ||
      record.expiresAt <= new Date()
    ) {
      throw new NotFoundException({
        code: 'EXPORT_UNAVAILABLE',
        message: 'Export is not ready or has expired',
      });
    }
    return {
      stream: await this.storage.read(record.storageKey),
      filename: `${record.requestedFilename ?? 'salary-result'}.${record.format.toLowerCase()}`,
      contentType: record.contentType,
    };
  }

  private async assertResource(userId: string, type: SavedResourceType, id: string): Promise<void> {
    const resource =
      type === 'CALCULATION'
        ? await this.prisma.savedCalculation.findUnique({ where: { id }, select: { userId: true } })
        : await this.prisma.savedComparison.findUnique({ where: { id }, select: { userId: true } });
    if (!resource)
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Saved resource not found',
      });
    if (resource.userId !== userId)
      throw new ForbiddenException({
        code: 'RESOURCE_FORBIDDEN',
        message: 'Saved resource belongs to another user',
      });
  }

  private async ownerExport(userId: string, id: string): Promise<Export> {
    const record = await this.prisma.export.findUnique({ where: { id } });
    if (!record)
      throw new NotFoundException({ code: 'EXPORT_NOT_FOUND', message: 'Export not found' });
    if (record.userId !== userId)
      throw new ForbiddenException({
        code: 'RESOURCE_FORBIDDEN',
        message: 'Export belongs to another user',
      });
    return record;
  }

  private toView(record: Export): ExportView {
    return {
      id: record.id,
      resourceType: record.resourceType,
      resourceId: record.calculationId ?? record.comparisonId,
      format: record.format,
      status: record.status,
      filename: record.requestedFilename,
      contentType: record.contentType,
      sizeBytes: record.sizeBytes,
      errorCode: record.errorCode,
      attempts: record.attempts,
      expiresAt: record.expiresAt,
      completedAt: record.completedAt,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }
}
