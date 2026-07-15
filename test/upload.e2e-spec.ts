import { VersioningType, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AdminController } from '../src/modules/admin/admin.controller';
import { AdminService } from '../src/modules/admin/admin.service';
import { TaxImportService } from '../src/modules/admin/tax-import.service';

describe('CSV upload limits (e2e)', () => {
  let app: INestApplication;
  const imports = {
    preview: jest.fn().mockReturnValue({ valid: true, rows: [], errors: [] }),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AdminController],
      providers: [
        { provide: AdminService, useValue: {} },
        { provide: TaxImportService, useValue: imports },
      ],
    }).compile();
    app = module.createNestApplication();
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    await app.init();
  });

  afterAll(async () => app.close());

  it('accepts one small CSV and forwards its MIME metadata', async () => {
    await request(app.getHttpServer())
      .post('/v1/admin/tax-imports/preview')
      .attach('file', Buffer.from('lower_bound,upper_bound,rate_percent\n0,,10\n'), {
        filename: 'brackets.csv',
        contentType: 'text/csv',
      })
      .expect(201);

    expect(imports.preview).toHaveBeenCalledWith(
      expect.objectContaining({ originalname: 'brackets.csv', mimetype: 'text/csv' }),
    );
  });

  it('rejects an upload larger than one mebibyte before parsing', async () => {
    await request(app.getHttpServer())
      .post('/v1/admin/tax-imports/preview')
      .attach('file', Buffer.alloc(1_048_577, 65), {
        filename: 'oversized.csv',
        contentType: 'text/csv',
      })
      .expect(413);
  });
});
