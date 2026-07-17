import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, type ProviderHealthStatus, type ProviderKind } from '@prisma/client';

import { PrismaService } from '../../common/database/prisma.service';

const SECRET_FIELD = /authorization|credential|password|secret|token|api.?key/i;

@Injectable()
export class ProvidersService {
  public constructor(private readonly prisma: PrismaService) {}

  public async list(): Promise<{ items: unknown[] }> {
    const items = await this.prisma.providerConfiguration.findMany({
      include: { healthChecks: { orderBy: { checkedAt: 'desc' }, take: 1 } },
      orderBy: [{ kind: 'asc' }, { displayName: 'asc' }],
    });
    return {
      items: items.map(({ healthChecks, ...provider }) => ({
        ...provider,
        latestHealth: healthChecks[0] ?? null,
      })),
    };
  }

  public async get(key: string): Promise<unknown> {
    const { healthChecks, ...provider } = await this.prisma.providerConfiguration.findUniqueOrThrow(
      {
        where: { key },
        include: { healthChecks: { orderBy: { checkedAt: 'desc' }, take: 1 } },
      },
    );
    return { ...provider, latestHealth: healthChecks[0] ?? null };
  }

  public upsert(
    key: string,
    input: {
      kind: ProviderKind;
      displayName: string;
      enabled: boolean;
      capabilities: string[];
      timeoutMs?: number | null;
      dailyRequestLimit?: number | null;
      publicMetadata?: Record<string, unknown>;
    },
    actorId: string,
  ): Promise<unknown> {
    const publicMetadata =
      input.publicMetadata === undefined
        ? undefined
        : this.safePublicMetadata(input.publicMetadata);
    const data = {
      kind: input.kind,
      displayName: input.displayName,
      enabled: input.enabled,
      capabilities: [...new Set(input.capabilities)],
      timeoutMs: input.timeoutMs,
      dailyRequestLimit: input.dailyRequestLimit,
      publicMetadata,
      updatedById: actorId,
    };
    return this.prisma.providerConfiguration.upsert({
      where: { key },
      create: { key, ...data },
      update: data,
    });
  }

  public async health(key: string): Promise<{ items: unknown[] }> {
    const provider = await this.prisma.providerConfiguration.findUniqueOrThrow({
      where: { key },
      select: { id: true },
    });
    const items = await this.prisma.providerHealth.findMany({
      where: { providerConfigurationId: provider.id },
      orderBy: { checkedAt: 'desc' },
      take: 50,
    });
    return { items };
  }

  public async usage(
    key: string,
    days: number,
  ): Promise<{
    requestCount: number;
    inputUnits: number;
    outputUnits: number;
    estimatedCostUsd: string;
    outcomes: Record<string, number>;
    since: Date;
  }> {
    const provider = await this.prisma.providerConfiguration.findUniqueOrThrow({
      where: { key },
      select: { id: true },
    });
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const where = { providerConfigurationId: provider.id, occurredAt: { gte: since } };
    const [totals, grouped] = await Promise.all([
      this.prisma.providerUsageEvent.aggregate({
        where,
        _count: { _all: true },
        _sum: { inputUnits: true, outputUnits: true, estimatedCostUsd: true },
      }),
      this.prisma.providerUsageEvent.groupBy({
        by: ['outcome'],
        where,
        _count: { _all: true },
      }),
    ]);
    return {
      requestCount: totals._count._all,
      inputUnits: totals._sum.inputUnits ?? 0,
      outputUnits: totals._sum.outputUnits ?? 0,
      estimatedCostUsd: totals._sum.estimatedCostUsd?.toFixed(8) ?? '0.00000000',
      outcomes: Object.fromEntries(grouped.map((item) => [item.outcome, item._count._all])),
      since,
    };
  }

  public async recordHealth(
    key: string,
    status: ProviderHealthStatus,
    latencyMs?: number,
    errorCode?: string,
  ): Promise<void> {
    const provider = await this.prisma.providerConfiguration.findUniqueOrThrow({
      where: { key },
      select: { id: true },
    });
    await this.prisma.providerHealth.create({
      data: { providerConfigurationId: provider.id, status, latencyMs, errorCode },
    });
  }

  public async recordUsage(input: {
    providerConfigurationId: string;
    userId?: string;
    capability: string;
    providerRequestId?: string;
    inputUnits?: number | null;
    outputUnits?: number | null;
    estimatedCostUsd?: Prisma.Decimal | null;
    outcome: string;
  }): Promise<void> {
    await this.prisma.providerUsageEvent.create({ data: input });
  }

  private safePublicMetadata(value: Record<string, unknown>): Prisma.InputJsonValue {
    this.assertNoSecretFields(value);
    return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
  }

  private assertNoSecretFields(value: unknown, path = 'publicMetadata'): void {
    if (Array.isArray(value)) {
      value.forEach((item, index) => this.assertNoSecretFields(item, `${path}[${index}]`));
      return;
    }
    if (typeof value !== 'object' || value === null) return;
    for (const [key, item] of Object.entries(value)) {
      if (SECRET_FIELD.test(key)) {
        throw new BadRequestException({
          code: 'PROVIDER_SECRET_METADATA_FORBIDDEN',
          message: `Secret bearing field ${path}.${key} cannot be stored`,
        });
      }
      this.assertNoSecretFields(item, `${path}.${key}`);
    }
  }
}
