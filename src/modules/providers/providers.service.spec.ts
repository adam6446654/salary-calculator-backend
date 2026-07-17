import { BadRequestException } from '@nestjs/common';
import { ProviderHealthStatus, ProviderKind } from '@prisma/client';

import { ProvidersService } from './providers.service';

describe('ProvidersService', () => {
  it('never accepts credentials in provider metadata', async () => {
    const prisma = { providerConfiguration: { upsert: jest.fn() } };
    const service = new ProvidersService(prisma as never);

    expect(() =>
      service.upsert(
        'openai',
        {
          kind: ProviderKind.OPENAI,
          displayName: 'OpenAI',
          enabled: true,
          capabilities: ['structured_text'],
          publicMetadata: { endpointRegion: 'global', nested: { apiKey: 'must-not-persist' } },
        },
        'admin-1',
      ),
    ).toThrow(BadRequestException);
    expect(prisma.providerConfiguration.upsert).not.toHaveBeenCalled();
  });

  it('deduplicates declared capabilities before saving public configuration', async () => {
    const prisma = {
      providerConfiguration: { upsert: jest.fn().mockResolvedValue({ id: 'provider-1' }) },
    };
    const service = new ProvidersService(prisma as never);

    await service.upsert(
      'openai',
      {
        kind: ProviderKind.OPENAI,
        displayName: 'OpenAI',
        enabled: false,
        capabilities: ['structured_text', 'structured_text'],
      },
      'admin-1',
    );

    expect(prisma.providerConfiguration.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ capabilities: ['structured_text'] }),
      }),
    );
  });

  it('returns bounded usage totals without exposing individual user activity', async () => {
    const prisma = {
      providerConfiguration: { findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'p-1' }) },
      providerUsageEvent: {
        aggregate: jest.fn().mockResolvedValue({
          _count: { _all: 3 },
          _sum: {
            inputUnits: 120,
            outputUnits: 30,
            estimatedCostUsd: { toFixed: () => '0.12500000' },
          },
        }),
        groupBy: jest.fn().mockResolvedValue([
          { outcome: 'COMPLETE', _count: { _all: 2 } },
          { outcome: 'OPENAI_RATE_LIMITED', _count: { _all: 1 } },
        ]),
      },
    };
    const service = new ProvidersService(prisma as never);

    await expect(service.usage('openai', 7)).resolves.toEqual(
      expect.objectContaining({
        requestCount: 3,
        inputUnits: 120,
        outputUnits: 30,
        estimatedCostUsd: '0.12500000',
        outcomes: { COMPLETE: 2, OPENAI_RATE_LIMITED: 1 },
      }),
    );
  });

  it('keeps provider health as append only observations', async () => {
    const prisma = {
      providerConfiguration: { findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'p-1' }) },
      providerHealth: { create: jest.fn().mockResolvedValue({ id: 'health-1' }) },
    };
    const service = new ProvidersService(prisma as never);

    await service.recordHealth('openai', ProviderHealthStatus.HEALTHY, 82);

    expect(prisma.providerHealth.create).toHaveBeenCalledWith({
      data: {
        providerConfigurationId: 'p-1',
        status: 'HEALTHY',
        latencyMs: 82,
        errorCode: undefined,
      },
    });
  });
});
