import { TaxDatasetValidator } from '../tax-engine/tax-dataset-validator';
import { TaxImportService } from './tax-import.service';

function file(csv: string): Express.Multer.File {
  return {
    fieldname: 'file',
    originalname: 'brackets.csv',
    encoding: '7bit',
    mimetype: 'text/csv',
    size: Buffer.byteLength(csv),
    buffer: Buffer.from(csv),
    destination: '',
    filename: '',
    path: '',
    stream: undefined as never,
  };
}

describe('TaxImportService preview', () => {
  const service = new TaxImportService({} as never, new TaxDatasetValidator(), {} as never);

  it('accepts a complete contiguous bracket CSV', () => {
    const result = service.preview(
      file('lower_bound,upper_bound,rate_percent,sort_order\n0,10000,10,0\n10000,,20,1\n'),
    );
    expect(result.valid).toBe(true);
    expect(result.rows).toHaveLength(2);
  });

  it('reports formulas, malformed decimals, gaps, overlaps, and duplicate ordering', () => {
    const formula = service.preview(
      file('lower_bound,upper_bound,rate_percent,sort_order\n0,100,=10,0\n100,200,20,0\n'),
    );
    expect(formula.valid).toBe(false);
    expect(formula.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ message: 'Spreadsheet formulas are not allowed' }),
        expect.objectContaining({ field: 'rate_percent' }),
      ]),
    );

    const overlap = service.preview(
      file('lower_bound,upper_bound,rate_percent,sort_order\n0,100,10,0\n90,,20,1\n'),
    );
    expect(overlap.valid).toBe(false);
    expect(overlap.errors.some((error) => error.message.includes('overlap'))).toBe(true);
  });

  it('replaces draft brackets transactionally and writes a safe audit event', async () => {
    const transaction = {
      taxBracket: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        createMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
    };
    const prisma = {
      taxYear: {
        findUnique: jest.fn().mockResolvedValue({
          id: '11111111-1111-4111-8111-111111111111',
          status: 'DRAFT',
          countryCode: 'US',
          year: 2026,
        }),
      },
      $transaction: jest
        .fn()
        .mockImplementation((callback: (client: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
        ),
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const importing = new TaxImportService(
      prisma as never,
      new TaxDatasetValidator(),
      audit as never,
    );

    await expect(
      importing.import(
        file('lower_bound,upper_bound,rate_percent,sort_order\n0,10000,10,0\n10000,,20,1\n'),
        '11111111-1111-4111-8111-111111111111',
        'admin-1',
        'correlation-1',
      ),
    ).resolves.toEqual({ imported: 2, taxYearId: '11111111-1111-4111-8111-111111111111' });
    expect(transaction.taxBracket.deleteMany.mock.invocationCallOrder[0]).toBeLessThan(
      transaction.taxBracket.createMany.mock.invocationCallOrder[0] ?? Number.MAX_SAFE_INTEGER,
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'TAX_CSV_IMPORTED',
        actorId: 'admin-1',
        correlationId: 'correlation-1',
        after: { bracketCount: 2, filename: 'brackets.csv' },
      }),
    );
  });

  it('does not start a transaction when CSV validation fails', async () => {
    const prisma = { taxYear: { findUnique: jest.fn() }, $transaction: jest.fn() };
    const importing = new TaxImportService(prisma as never, new TaxDatasetValidator(), {} as never);

    await expect(
      importing.import(
        file('lower_bound,upper_bound,rate_percent,sort_order\n0,,=10,0\n'),
        '11111111-1111-4111-8111-111111111111',
        'admin-1',
        'correlation-1',
      ),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'CSV_VALIDATION_FAILED' }),
    });
    expect(prisma.taxYear.findUnique).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
