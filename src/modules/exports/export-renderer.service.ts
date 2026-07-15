import { Injectable } from '@nestjs/common';
import type { ExportFormat } from '@prisma/client';
import PDFDocument from 'pdfkit';

@Injectable()
export class ExportRendererService {
  public render(
    format: ExportFormat,
    title: string,
    result: unknown,
  ): Promise<{ data: Buffer; contentType: string; extension: string }> {
    return format === 'CSV' ? Promise.resolve(this.csv(title, result)) : this.pdf(title, result);
  }

  private csv(
    title: string,
    result: unknown,
  ): { data: Buffer; contentType: string; extension: string } {
    const rows: string[] = ['section,key,value', this.row('meta', 'title', title)];
    this.flatten(result).forEach(([key, value]) => rows.push(this.row('result', key, value)));
    rows.push(
      this.row(
        'notice',
        'tax_estimate',
        'Tax and mandatory deduction figures are estimates, not tax, legal, or financial advice.',
      ),
    );
    return {
      data: Buffer.from(`\uFEFF${rows.join('\r\n')}\r\n`, 'utf8'),
      contentType: 'text/csv; charset=utf-8',
      extension: 'csv',
    };
  }

  private pdf(
    title: string,
    result: unknown,
  ): Promise<{ data: Buffer; contentType: string; extension: string }> {
    return new Promise((resolve, reject) => {
      const document = new PDFDocument({
        size: 'A4',
        margin: 50,
        info: { Title: title, Author: 'Salary Calculator' },
      });
      const chunks: Buffer[] = [];
      document.on('data', (chunk: Buffer) => chunks.push(chunk));
      document.on('error', reject);
      document.on('end', () =>
        resolve({ data: Buffer.concat(chunks), contentType: 'application/pdf', extension: 'pdf' }),
      );
      document.fontSize(18).text(title);
      document
        .moveDown()
        .fontSize(9)
        .text(
          'Tax and mandatory deduction figures are estimates, not tax, legal, or financial advice.',
        );
      document.moveDown().fontSize(10);
      this.flatten(result).forEach(([key, value]) => document.text(`${key}: ${value}`));
      document.end();
    });
  }

  private flatten(value: unknown, prefix = ''): Array<[string, string]> {
    if (value === null || value === undefined) return [[prefix, '']];
    if (typeof value === 'string') return [[prefix, value]];
    if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
      return [[prefix, value.toString()]];
    }
    if (typeof value !== 'object') return [[prefix, '[unsupported value]']];
    if (Array.isArray(value))
      return value.flatMap((item, index) => this.flatten(item, `${prefix}[${index}]`));
    return Object.entries(value).flatMap(([key, item]) =>
      this.flatten(item, prefix ? `${prefix}.${key}` : key),
    );
  }

  private row(section: string, key: string, value: string): string {
    return [section, key, value]
      .map((cell) => {
        const safe = /^[=+\-@]/.test(cell) ? `'${cell}` : cell;
        return `"${safe.replaceAll('"', '""')}"`;
      })
      .join(',');
  }
}
