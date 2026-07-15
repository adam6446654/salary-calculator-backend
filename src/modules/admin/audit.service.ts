import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../common/database/prisma.service';

@Injectable()
export class AuditService {
  public constructor(private readonly prisma: PrismaService) {}

  public async record(input: {
    actorId: string;
    action: string;
    entityType: string;
    entityId?: string;
    countryCode?: string;
    taxYear?: number;
    before?: unknown;
    after?: unknown;
    correlationId: string;
  }): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        actorId: input.actorId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        countryCode: input.countryCode,
        taxYear: input.taxYear,
        beforeSummary: input.before === undefined ? undefined : this.safeJson(input.before),
        afterSummary: input.after === undefined ? undefined : this.safeJson(input.after),
        correlationId: input.correlationId,
      },
    });
  }

  private safeJson(value: unknown): Prisma.InputJsonValue {
    const serialized = JSON.stringify(value, (key, item: unknown) =>
      /password|token|secret/i.test(key) ? '[REDACTED]' : item,
    );
    return JSON.parse(serialized) as Prisma.InputJsonValue;
  }
}
