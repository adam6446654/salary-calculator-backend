import { BadRequestException, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { parse } from 'csv-parse/sync';

import { PrismaService } from '../../common/database/prisma.service';
import { TaxDatasetValidator } from '../tax-engine/tax-dataset-validator';
import { AuditService } from './audit.service';

interface CsvRow {
  lower_bound?: string;
  upper_bound?: string;
  rate_percent?: string;
  sort_order?: string;
}
interface ParsedBracket {
  lowerBound: string;
  upperBound: string | null;
  ratePercent: string;
  sortOrder: number;
}

@Injectable()
export class TaxImportService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly validator: TaxDatasetValidator,
    private readonly audit: AuditService,
  ) {}

  public preview(file: Express.Multer.File): {
    valid: boolean;
    rows: ParsedBracket[];
    errors: Array<{ row: number; field: string; message: string }>;
  } {
    if (!file || file.mimetype !== 'text/csv')
      throw new BadRequestException({
        code: 'CSV_FILE_INVALID',
        message: 'A text/csv file is required',
      });
    let records: CsvRow[];
    try {
      records = parse(file.buffer, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        bom: true,
        max_record_size: 10_000,
      });
    } catch {
      throw new BadRequestException({
        code: 'CSV_PARSE_FAILED',
        message: 'CSV could not be parsed safely',
      });
    }
    const errors: Array<{ row: number; field: string; message: string }> = [];
    const rows: ParsedBracket[] = [];
    records.forEach((row, index) => {
      const number = index + 2;
      for (const [field, value] of Object.entries(row))
        if (typeof value === 'string' && /^[=+\-@]/.test(value))
          errors.push({ row: number, field, message: 'Spreadsheet formulas are not allowed' });
      const lower = row.lower_bound ?? '';
      const upper =
        row.upper_bound?.toLowerCase() === 'null' || row.upper_bound === ''
          ? null
          : (row.upper_bound ?? null);
      const rate = row.rate_percent ?? '';
      const sort = Number(row.sort_order ?? index);
      if (!/^\d+(?:\.\d{1,12})?$/.test(lower))
        errors.push({ row: number, field: 'lower_bound', message: 'Invalid non-negative decimal' });
      if (upper !== null && !/^\d+(?:\.\d{1,12})?$/.test(upper))
        errors.push({ row: number, field: 'upper_bound', message: 'Invalid decimal or null' });
      if (!/^\d+(?:\.\d{1,12})?$/.test(rate))
        errors.push({ row: number, field: 'rate_percent', message: 'Invalid percentage' });
      if (!Number.isInteger(sort) || sort < 0)
        errors.push({ row: number, field: 'sort_order', message: 'Invalid sort order' });
      rows.push({ lowerBound: lower, upperBound: upper, ratePercent: rate, sortOrder: sort });
    });
    if (errors.length === 0) {
      this.validator
        .validateBrackets(rows)
        .forEach((message) => errors.push({ row: 0, field: 'brackets', message }));
      const sortOrders = new Set(rows.map((row) => row.sortOrder));
      if (sortOrders.size !== rows.length)
        errors.push({ row: 0, field: 'sort_order', message: 'Duplicate sort order' });
    }
    return { valid: errors.length === 0, rows, errors };
  }

  public async import(
    file: Express.Multer.File,
    taxYearId: string,
    actorId: string,
    correlationId: string,
  ): Promise<unknown> {
    const preview = this.preview(file);
    if (!preview.valid)
      throw new UnprocessableEntityException({
        code: 'CSV_VALIDATION_FAILED',
        message: 'CSV contains validation errors',
        errors: preview.errors,
      });
    const year = await this.prisma.taxYear.findUnique({ where: { id: taxYearId } });
    if (!year)
      throw new UnprocessableEntityException({
        code: 'TAX_YEAR_NOT_FOUND',
        message: 'Tax year not found',
      });
    if (year.status !== 'DRAFT')
      throw new UnprocessableEntityException({
        code: 'PUBLISHED_DATASET_IMMUTABLE',
        message: 'CSV can only replace brackets in a draft dataset',
      });
    await this.prisma.$transaction(async (transaction) => {
      await transaction.taxBracket.deleteMany({ where: { taxYearId } });
      await transaction.taxBracket.createMany({
        data: preview.rows.map((row) => ({ taxYearId, ...row })),
      });
    });
    await this.audit.record({
      actorId,
      correlationId,
      action: 'TAX_CSV_IMPORTED',
      entityType: 'TaxYear',
      entityId: taxYearId,
      countryCode: year.countryCode,
      taxYear: year.year,
      after: { bracketCount: preview.rows.length, filename: file.originalname },
    });
    return { imported: preview.rows.length, taxYearId };
  }
}
