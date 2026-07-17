import { ConfigService } from '@nestjs/config';
import { BadRequestException } from '@nestjs/common';
import { FeatureFlagScope } from '@prisma/client';

import { FeatureFlagsService } from './feature-flags.service';

describe('FeatureFlagsService', () => {
  it('keeps every new product feature disabled when no override exists', async () => {
    const prisma = { featureFlag: { findUnique: jest.fn().mockResolvedValue(null) } };
    const config = { get: jest.fn().mockReturnValue(false) };
    const service = new FeatureFlagsService(prisma as never, config as never);

    const result = await service.list('user-1');

    expect(result.items).toHaveLength(15);
    expect(result.items.every((item) => !item.enabled)).toBe(true);
    expect(result.items.every((item) => !('environmentKey' in item))).toBe(true);
    expect(config.get).toHaveBeenCalledTimes(15);
  });

  it('applies a current user override after the stored base and global override', async () => {
    const prisma = {
      featureFlag: {
        findUnique: jest.fn().mockResolvedValue({
          enabled: false,
          overrides: [
            { scope: FeatureFlagScope.GLOBAL, scopeKey: 'global', enabled: false },
            { scope: FeatureFlagScope.USER, scopeKey: 'user-1', enabled: true },
          ],
        }),
      },
    };
    const service = new FeatureFlagsService(prisma as never, new ConfigService());

    const result = await service.resolve('aiWritingEnabled', 'user-1');

    expect(result).toEqual(expect.objectContaining({ enabled: true, source: 'user_override' }));
    expect(prisma.featureFlag.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key: 'aiWritingEnabled' } }),
    );
  });

  it('returns a structured refusal and never enables a disabled feature implicitly', async () => {
    const prisma = { featureFlag: { findUnique: jest.fn().mockResolvedValue(null) } };
    const service = new FeatureFlagsService(
      prisma as never,
      { get: jest.fn().mockReturnValue(false) } as never,
    );

    await expect(service.assertEnabled('careerAssistantEnabled', 'user-1')).rejects.toMatchObject({
      response: {
        code: 'FEATURE_DISABLED',
        message: 'Career assistant is currently unavailable',
      },
    });
  });

  it('requires a user identifier for a user scoped override', async () => {
    const service = new FeatureFlagsService({} as never, {} as never);

    await expect(
      service.setOverride(
        'careerProfileEnabled',
        { scope: FeatureFlagScope.USER, enabled: true },
        'admin-1',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('never sends the environment variable name to Prisma or API callers', async () => {
    const prisma = {
      featureFlag: {
        upsert: jest.fn().mockResolvedValue({ id: 'flag-1' }),
        findUnique: jest.fn().mockResolvedValue({ enabled: true, overrides: [] }),
      },
    };
    const service = new FeatureFlagsService(
      prisma as never,
      { get: jest.fn().mockReturnValue(false) } as never,
    );

    const result = await service.setBase('aiWritingEnabled', true, 'admin-1');

    expect(prisma.featureFlag.upsert).toHaveBeenCalledWith({
      where: { key: 'aiWritingEnabled' },
      create: {
        key: 'aiWritingEnabled',
        publicName: 'AI writing assistance',
        description: 'Grounded writing assistance using confirmed user facts',
        enabled: true,
        updatedById: 'admin-1',
      },
      update: expect.objectContaining({ enabled: true, updatedById: 'admin-1' }),
    });
    expect(result).not.toHaveProperty('environmentKey');
  });

  it('rejects an already expired override before touching the database', async () => {
    const prisma = { featureFlag: { upsert: jest.fn() } };
    const service = new FeatureFlagsService(prisma as never, {} as never);

    await expect(
      service.setOverride(
        'careerProfileEnabled',
        {
          scope: FeatureFlagScope.GLOBAL,
          enabled: true,
          expiresAt: '2020-01-01T00:00:00.000Z',
        },
        'admin-1',
      ),
    ).rejects.toMatchObject({ response: { code: 'FEATURE_OVERRIDE_EXPIRY_INVALID' } });
    expect(prisma.featureFlag.upsert).not.toHaveBeenCalled();
  });
});
