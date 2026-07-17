import { ConflictException, ForbiddenException } from '@nestjs/common';
import { ConsentAction, ConsentPurpose } from '@prisma/client';

import { ConsentService } from './consent.service';

describe('ConsentService', () => {
  it('returns only the current notice and whether its latest event is a grant', async () => {
    const prisma = {
      consentVersion: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'notice-1',
            purpose: ConsentPurpose.AI_ASSISTANCE,
            version: '1.0',
            notice: 'AI assistance notice',
            noticeHash: 'private-hash',
            effectiveAt: new Date('2026-01-01T00:00:00.000Z'),
            records: [
              {
                action: ConsentAction.GRANTED,
                recordedAt: new Date('2026-02-01T00:00:00.000Z'),
              },
            ],
          },
        ]),
      },
    };
    const service = new ConsentService(prisma as never);

    const result = await service.notices('user-1');

    expect(result.items[0]).toEqual({
      id: 'notice-1',
      purpose: ConsentPurpose.AI_ASSISTANCE,
      version: '1.0',
      notice: 'AI assistance notice',
      effectiveAt: new Date('2026-01-01T00:00:00.000Z'),
      granted: true,
      grantedAt: new Date('2026-02-01T00:00:00.000Z'),
    });
    expect(result.items[0]).not.toHaveProperty('noticeHash');
  });

  it('rejects a stale or inactive notice instead of recording ambiguous consent', async () => {
    const prisma = { consentVersion: { findFirst: jest.fn().mockResolvedValue(null) } };
    const service = new ConsentService(prisma as never);

    await expect(
      service.grant('user-1', {
        purpose: ConsentPurpose.AI_ASSISTANCE,
        version: 'old',
        source: 'web',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('appends a grant without changing an earlier consent event', async () => {
    const recordedAt = new Date('2026-07-17T00:00:00.000Z');
    const prisma = {
      consentVersion: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'notice-2',
          purpose: ConsentPurpose.AI_ASSISTANCE,
        }),
      },
      consentRecord: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          id: 'consent-2',
          action: ConsentAction.GRANTED,
          recordedAt,
          consentVersion: { purpose: ConsentPurpose.AI_ASSISTANCE, version: '2.0' },
        }),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
    };
    const service = new ConsentService(prisma as never);

    await expect(
      service.grant('user-1', {
        purpose: ConsentPurpose.AI_ASSISTANCE,
        version: '2.0',
        source: 'web',
      }),
    ).resolves.toEqual({
      id: 'consent-2',
      purpose: ConsentPurpose.AI_ASSISTANCE,
      version: '2.0',
      action: ConsentAction.GRANTED,
      recordedAt,
    });
    expect(prisma.consentRecord.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'user-1',
        consentVersionId: 'notice-2',
        action: ConsentAction.GRANTED,
        source: 'web',
      }),
      include: expect.any(Object),
    });
    expect(prisma.consentRecord.update).not.toHaveBeenCalled();
    expect(prisma.consentRecord.updateMany).not.toHaveBeenCalled();
  });

  it('records withdrawal as a second event and leaves the grant unchanged', async () => {
    const current = {
      id: 'consent-1',
      userId: 'user-1',
      consentVersionId: 'notice-1',
      action: ConsentAction.GRANTED,
      consentVersion: { purpose: ConsentPurpose.AI_ASSISTANCE },
    };
    const prisma = {
      consentRecord: {
        findFirst: jest.fn().mockResolvedValue(current),
        create: jest.fn().mockResolvedValue({ id: 'withdrawal-1' }),
        update: jest.fn(),
      },
    };
    const service = new ConsentService(prisma as never);

    await service.withdraw('user-1', ConsentPurpose.AI_ASSISTANCE);

    expect(prisma.consentRecord.create).toHaveBeenCalledWith({
      data: {
        userId: 'user-1',
        consentVersionId: 'notice-1',
        action: ConsentAction.WITHDRAWN,
        source: 'user_request',
        evidence: { withdrawalOf: 'consent-1' },
      },
    });
    expect(prisma.consentRecord.update).not.toHaveBeenCalled();
  });

  it('blocks provider work when current purpose specific consent is missing', async () => {
    const prisma = { consentRecord: { findFirst: jest.fn().mockResolvedValue(null) } };
    const service = new ConsentService(prisma as never);

    await expect(
      service.requireCurrent('user-1', ConsentPurpose.PUBLIC_WEB_RESEARCH),
    ).rejects.toMatchObject({
      response: {
        code: 'CONSENT_REQUIRED',
        message: 'Current consent for public web research is required',
      },
    });
    await expect(
      service.requireCurrent('user-1', ConsentPurpose.PUBLIC_WEB_RESEARCH),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('does not activate a notice before users can read it', async () => {
    const prisma = {
      consentVersion: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'notice-future',
          effectiveAt: new Date(Date.now() + 60_000),
        }),
      },
    };
    const service = new ConsentService(prisma as never);

    await expect(service.activateVersion('notice-future')).rejects.toMatchObject({
      response: { code: 'CONSENT_VERSION_NOT_EFFECTIVE' },
    });
  });
});
