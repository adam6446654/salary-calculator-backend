import { BadRequestException } from '@nestjs/common';
import { DataSourceKind } from '@prisma/client';

import { DataSourcesService } from './data-sources.service';

describe('DataSourcesService', () => {
  it('publishes provenance without internal identifiers or private metadata', async () => {
    const prisma = {
      dataSource: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'source-1',
            key: 'official_registry',
            name: 'Official registry',
            kind: DataSourceKind.OFFICIAL,
            authority: 'Registry authority',
            sourceUrl: 'https://registry.example.test',
            licenseName: null,
            licenseUrl: null,
            geographies: ['GB'],
            effectiveFrom: null,
            effectiveTo: null,
            refreshCadence: 'on demand',
            lastCheckedAt: null,
            active: true,
            metadata: { internalContract: 'private' },
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ]),
      },
    };
    const service = new DataSourcesService(prisma as never);

    const result = await service.publicList();

    expect(result.items[0]).not.toHaveProperty('id');
    expect(result.items[0]).not.toHaveProperty('metadata');
    expect(result.items[0]).not.toHaveProperty('createdAt');
    expect(result.items[0]).not.toHaveProperty('updatedAt');
    expect(result.items[0]).toEqual(expect.objectContaining({ key: 'official_registry' }));
  });

  it('rejects a source whose effective dates are reversed', async () => {
    const service = new DataSourcesService({} as never);

    await expect(
      service.upsert('invalid_source', {
        name: 'Invalid source',
        kind: DataSourceKind.OFFICIAL,
        authority: 'Authority',
        geographies: ['gb'],
        effectiveFrom: '2026-12-31',
        effectiveTo: '2026-01-01',
        active: false,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects credential shaped fields even inside nested metadata', async () => {
    const service = new DataSourcesService({} as never);

    await expect(
      service.upsert('private_source', {
        name: 'Invalid source',
        kind: DataSourceKind.OFFICIAL,
        authority: 'Authority',
        geographies: ['gb'],
        active: false,
        metadata: { contract: { accessToken: 'must-not-persist' } },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
