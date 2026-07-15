import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../../common/database/prisma.service';

@Injectable()
export class TaxReferenceService {
  public constructor(private readonly prisma: PrismaService) {}

  public async countries(): Promise<
    Array<{ code: string; name: string; defaultCurrency: string }>
  > {
    return this.prisma.country.findMany({
      where: { active: true, taxYears: { some: { status: 'PUBLISHED' } } },
      select: { code: true, name: true, defaultCurrency: true },
      orderBy: { name: 'asc' },
    });
  }

  public async taxYears(codeInput: string): Promise<
    Array<{
      id: string;
      year: number;
      effectiveFrom: Date;
      effectiveTo: Date | null;
      currency: string;
      ruleVersion: number;
      source: { name: string | null; url: string | null; lastReviewedAt: Date | null };
    }>
  > {
    const code = codeInput.toUpperCase();
    const country = await this.prisma.country.findUnique({ where: { code } });
    if (!country || !country.active)
      throw new NotFoundException({ code: 'COUNTRY_NOT_FOUND', message: 'Unsupported country' });
    const rows = await this.prisma.taxYear.findMany({
      where: { countryCode: code, status: 'PUBLISHED' },
      orderBy: [{ year: 'desc' }, { ruleVersion: 'desc' }],
    });
    return rows.map((row) => ({
      id: row.id,
      year: row.year,
      effectiveFrom: row.effectiveFrom,
      effectiveTo: row.effectiveTo,
      currency: row.currency,
      ruleVersion: row.ruleVersion,
      source: {
        name: row.officialSourceName,
        url: row.officialSourceUrl,
        lastReviewedAt: row.lastReviewedAt,
      },
    }));
  }
}
