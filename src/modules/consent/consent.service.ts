import { createHash } from 'node:crypto';

import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConsentAction, ConsentPurpose, Prisma } from '@prisma/client';

import { PrismaService } from '../../common/database/prisma.service';

type ConsentRecordWithVersion = Prisma.ConsentRecordGetPayload<{
  include: { consentVersion: true };
}>;

@Injectable()
export class ConsentService {
  public constructor(private readonly prisma: PrismaService) {}

  public async notices(userId: string): Promise<{ items: unknown[] }> {
    const now = new Date();
    const versions = await this.prisma.consentVersion.findMany({
      where: {
        active: true,
        effectiveAt: { lte: now },
        OR: [{ retiredAt: null }, { retiredAt: { gt: now } }],
      },
      include: {
        records: {
          where: { userId },
          orderBy: { recordedAt: 'desc' },
          take: 1,
        },
      },
      orderBy: [{ purpose: 'asc' }, { effectiveAt: 'desc' }],
    });
    return {
      items: versions.map((version) => {
        const current = version.records[0];
        const granted = current?.action === ConsentAction.GRANTED;
        return {
          id: version.id,
          purpose: version.purpose,
          version: version.version,
          notice: version.notice,
          effectiveAt: version.effectiveAt,
          granted,
          grantedAt: granted ? current.recordedAt : null,
        };
      }),
    };
  }

  public async history(userId: string): Promise<{ items: unknown[] }> {
    const records = await this.prisma.consentRecord.findMany({
      where: { userId },
      include: { consentVersion: { select: { purpose: true, version: true } } },
      orderBy: { recordedAt: 'desc' },
    });
    return { items: records.map((record) => this.recordView(record)) };
  }

  public async grant(
    userId: string,
    input: { purpose: ConsentPurpose; version: string; source: string },
  ): Promise<unknown> {
    const now = new Date();
    const consentVersion = await this.prisma.consentVersion.findFirst({
      where: {
        purpose: input.purpose,
        version: input.version,
        active: true,
        effectiveAt: { lte: now },
        OR: [{ retiredAt: null }, { retiredAt: { gt: now } }],
      },
    });
    if (!consentVersion) {
      throw new ConflictException({
        code: 'CONSENT_VERSION_STALE',
        message: 'The consent notice has changed. Review the current notice before continuing',
      });
    }
    const current = await this.latestRecord(userId, input.purpose);
    if (
      current?.action === ConsentAction.GRANTED &&
      current.consentVersionId === consentVersion.id
    ) {
      return this.recordView(current);
    }

    const record = await this.prisma.consentRecord.create({
      data: {
        userId,
        consentVersionId: consentVersion.id,
        action: ConsentAction.GRANTED,
        source: input.source,
        evidence: { acceptedVersion: input.version },
      },
      include: { consentVersion: { select: { purpose: true, version: true } } },
    });
    return this.recordView(record);
  }

  public async withdraw(userId: string, purpose: ConsentPurpose): Promise<void> {
    const current = await this.latestRecord(userId, purpose);
    if (!current || current.action === ConsentAction.WITHDRAWN) return;
    await this.prisma.consentRecord.create({
      data: {
        userId,
        consentVersionId: current.consentVersionId,
        action: ConsentAction.WITHDRAWN,
        source: 'user_request',
        evidence: { withdrawalOf: current.id },
      },
    });
  }

  public async requireCurrent(userId: string, purpose: ConsentPurpose): Promise<{ id: string }> {
    const current = await this.latestRecord(userId, purpose);
    const now = new Date();
    if (
      !current ||
      current.action !== ConsentAction.GRANTED ||
      !current.consentVersion.active ||
      current.consentVersion.effectiveAt > now ||
      (current.consentVersion.retiredAt !== null && current.consentVersion.retiredAt <= now)
    ) {
      throw new ForbiddenException({
        code: 'CONSENT_REQUIRED',
        message: `Current consent for ${purpose.toLowerCase().replaceAll('_', ' ')} is required`,
      });
    }
    return { id: current.id };
  }

  public async listVersions(): Promise<{ items: unknown[] }> {
    const versions = await this.prisma.consentVersion.findMany({
      orderBy: [{ purpose: 'asc' }, { effectiveAt: 'desc' }],
    });
    return { items: versions.map((version) => this.versionView(version)) };
  }

  public async createVersion(input: {
    purpose: ConsentPurpose;
    version: string;
    notice: string;
    effectiveAt: Date;
  }): Promise<unknown> {
    const notice = input.notice.trim();
    const created = await this.prisma.consentVersion.create({
      data: {
        ...input,
        notice,
        noticeHash: createHash('sha256').update(notice).digest('hex'),
      },
    });
    return this.versionView(created);
  }

  public async activateVersion(id: string): Promise<unknown> {
    const target = await this.prisma.consentVersion.findUnique({ where: { id } });
    if (!target) throw new NotFoundException('Consent version not found');
    const now = new Date();
    if (target.effectiveAt > now) {
      throw new ConflictException({
        code: 'CONSENT_VERSION_NOT_EFFECTIVE',
        message: 'A consent notice cannot be activated before its effective time',
      });
    }
    const activated = await this.prisma.$transaction(
      async (transaction) => {
        await transaction.consentVersion.updateMany({
          where: { purpose: target.purpose, active: true, id: { not: id } },
          data: { active: false, retiredAt: now },
        });
        return transaction.consentVersion.update({
          where: { id },
          data: { active: true, retiredAt: null },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    return this.versionView(activated);
  }

  private latestRecord(
    userId: string,
    purpose: ConsentPurpose,
  ): Promise<ConsentRecordWithVersion | null> {
    return this.prisma.consentRecord.findFirst({
      where: { userId, consentVersion: { purpose } },
      include: { consentVersion: true },
      orderBy: [{ recordedAt: 'desc' }, { id: 'desc' }],
    });
  }

  private recordView(record: {
    id: string;
    action: ConsentAction;
    recordedAt: Date;
    consentVersion: { purpose: ConsentPurpose; version: string };
  }): unknown {
    return {
      id: record.id,
      purpose: record.consentVersion.purpose,
      version: record.consentVersion.version,
      action: record.action,
      recordedAt: record.recordedAt,
    };
  }

  private versionView(version: {
    id: string;
    purpose: ConsentPurpose;
    version: string;
    notice: string;
    active: boolean;
    effectiveAt: Date;
    retiredAt: Date | null;
    createdAt: Date;
  }): unknown {
    return {
      id: version.id,
      purpose: version.purpose,
      version: version.version,
      notice: version.notice,
      active: version.active,
      effectiveAt: version.effectiveAt,
      retiredAt: version.retiredAt,
      createdAt: version.createdAt,
    };
  }
}
