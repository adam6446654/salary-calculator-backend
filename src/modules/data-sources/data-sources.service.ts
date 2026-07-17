import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, type DataSource, type DataSourceKind } from '@prisma/client';

import { PrismaService } from '../../common/database/prisma.service';

const SECRET_FIELD = /authorization|credential|password|secret|token|api.?key/i;

@Injectable()
export class DataSourcesService {
  public constructor(private readonly prisma: PrismaService) {}

  public async publicList(): Promise<{ items: unknown[] }> {
    const items = await this.prisma.dataSource.findMany({
      where: { active: true },
      orderBy: [{ kind: 'asc' }, { name: 'asc' }],
    });
    return { items: items.map((item) => this.publicView(item)) };
  }

  public async adminList(): Promise<{ items: unknown[] }> {
    const items = await this.prisma.dataSource.findMany({
      orderBy: [{ kind: 'asc' }, { name: 'asc' }],
    });
    return { items: items.map((item) => this.adminView(item)) };
  }

  public async upsert(
    key: string,
    input: {
      name: string;
      kind: DataSourceKind;
      authority: string;
      sourceUrl?: string;
      licenseName?: string;
      licenseUrl?: string;
      geographies: string[];
      effectiveFrom?: string;
      effectiveTo?: string;
      refreshCadence?: string;
      active: boolean;
      metadata?: Record<string, unknown>;
    },
  ): Promise<unknown> {
    if (
      input.effectiveFrom &&
      input.effectiveTo &&
      new Date(input.effectiveFrom) > new Date(input.effectiveTo)
    ) {
      throw new BadRequestException({
        code: 'DATA_SOURCE_PERIOD_INVALID',
        message: 'The effective end date must not be before the start date',
      });
    }
    if (input.active && !input.sourceUrl) {
      throw new BadRequestException({
        code: 'DATA_SOURCE_URL_REQUIRED',
        message: 'An active source needs a public source URL',
      });
    }
    if (input.metadata !== undefined) this.assertNoSecretFields(input.metadata);
    const data = {
      name: input.name,
      kind: input.kind,
      authority: input.authority,
      sourceUrl: input.sourceUrl,
      licenseName: input.licenseName,
      licenseUrl: input.licenseUrl,
      geographies: [...new Set(input.geographies.map((value) => value.toUpperCase()))],
      effectiveFrom: input.effectiveFrom ? new Date(input.effectiveFrom) : null,
      effectiveTo: input.effectiveTo ? new Date(input.effectiveTo) : null,
      refreshCadence: input.refreshCadence,
      active: input.active,
      metadata:
        input.metadata === undefined
          ? undefined
          : (JSON.parse(JSON.stringify(input.metadata)) as Prisma.InputJsonValue),
    };
    const saved = await this.prisma.dataSource.upsert({
      where: { key },
      create: { key, ...data },
      update: data,
    });
    return this.adminView(saved);
  }

  public async markChecked(key: string): Promise<unknown> {
    const saved = await this.prisma.dataSource.update({
      where: { key },
      data: { lastCheckedAt: new Date() },
    });
    return this.adminView(saved);
  }

  private publicView(item: DataSource): Record<string, unknown> {
    return {
      key: item.key,
      name: item.name,
      kind: item.kind,
      authority: item.authority,
      sourceUrl: item.sourceUrl,
      licenseName: item.licenseName,
      licenseUrl: item.licenseUrl,
      geographies: item.geographies,
      effectiveFrom: item.effectiveFrom?.toISOString().slice(0, 10) ?? null,
      effectiveTo: item.effectiveTo?.toISOString().slice(0, 10) ?? null,
      refreshCadence: item.refreshCadence,
      lastCheckedAt: item.lastCheckedAt,
      active: item.active,
    };
  }

  private adminView(item: DataSource): Record<string, unknown> {
    return { ...this.publicView(item), metadata: item.metadata };
  }

  private assertNoSecretFields(value: unknown, path = 'metadata'): void {
    if (Array.isArray(value)) {
      value.forEach((item, index) => this.assertNoSecretFields(item, `${path}[${index}]`));
      return;
    }
    if (typeof value !== 'object' || value === null) return;
    for (const [key, item] of Object.entries(value)) {
      if (SECRET_FIELD.test(key)) {
        throw new BadRequestException({
          code: 'DATA_SOURCE_SECRET_METADATA_FORBIDDEN',
          message: `Secret bearing field ${path}.${key} cannot be stored`,
        });
      }
      this.assertNoSecretFields(item, `${path}.${key}`);
    }
  }
}
