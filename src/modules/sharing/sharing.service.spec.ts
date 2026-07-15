import type { ConfigService } from '@nestjs/config';

import type { PrismaService } from '../../common/database/prisma.service';
import type { EmailService } from '../email/email.service';
import { SharingService } from './sharing.service';

const user = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'owner@example.com',
  role: 'USER' as const,
  emailVerified: true,
  tokenVersion: 0,
};

function setup() {
  const prisma = {
    savedCalculation: { findUnique: jest.fn() },
    savedComparison: { findUnique: jest.fn() },
    shareLink: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
  };
  const email = { shareLink: jest.fn() };
  const config = { getOrThrow: jest.fn(() => 'https://frontend.example') };
  return {
    service: new SharingService(
      prisma as unknown as PrismaService,
      email as unknown as EmailService,
      config as unknown as ConfigService,
    ),
    prisma,
    email,
  };
}

describe('SharingService', () => {
  it('requires verified email before any resource lookup', async () => {
    const { service, prisma } = setup();
    await expect(
      service.create({ ...user, emailVerified: false }, 'CALCULATION', 'resource-id'),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'EMAIL_VERIFICATION_REQUIRED' }),
    });
    expect(prisma.savedCalculation.findUnique).not.toHaveBeenCalled();
  });

  it('stores only a slug hash and an immutable latest-result snapshot', async () => {
    const { service, prisma, email } = setup();
    prisma.savedCalculation.findUnique.mockResolvedValue({
      userId: user.id,
      label: 'Offer',
      resultPayload: { value: 'old' },
      recalculatedResultPayload: { value: 'latest' },
    });
    prisma.shareLink.create.mockImplementation(({ data }) =>
      Promise.resolve({ id: 'link-id', expiresAt: null, ...data }),
    );
    email.shareLink.mockResolvedValue(undefined);
    const result = (await service.create(user, 'CALCULATION', 'resource-id')) as { slug: string };
    const data = prisma.shareLink.create.mock.calls[0]?.[0].data;
    expect(data.slugHash).toMatch(/^[a-f0-9]{64}$/);
    expect(data.slugHash).not.toContain(result.slug);
    expect(data.snapshotPayload).toEqual({ value: 'latest' });
    expect(data.labelSnapshot).toBe('Offer');
    expect(email.shareLink).toHaveBeenCalledWith(
      user.email,
      'Calculation share',
      expect.stringContaining(result.slug),
      null,
    );
  });

  it('returns a read-only sanitized snapshot and explicit expired state', async () => {
    const { service, prisma } = setup();
    prisma.shareLink.findUnique.mockResolvedValueOnce({
      resourceType: 'CALCULATION',
      revokedAt: null,
      expiresAt: null,
      labelSnapshot: 'Offer',
      snapshotPayload: { adjustedAnnualValue: '100.00' },
      calculation: { updatedAt: new Date('2026-07-14') },
      comparison: null,
    });
    await expect(service.publicResult('slug')).resolves.toMatchObject({
      sharedCopy: true,
      readOnly: true,
      label: 'Offer',
      result: { adjustedAnnualValue: '100.00' },
    });
    prisma.shareLink.findUnique.mockResolvedValueOnce({
      revokedAt: null,
      expiresAt: new Date(Date.now() - 1),
    });
    await expect(service.publicResult('expired')).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'SHARE_EXPIRED' }),
    });
  });
});
