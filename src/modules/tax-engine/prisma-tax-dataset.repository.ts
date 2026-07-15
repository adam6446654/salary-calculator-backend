import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../common/database/prisma.service';
import type { TaxDataset, TaxDatasetRepository } from './domain/tax.types';

@Injectable()
export class PrismaTaxDatasetRepository implements TaxDatasetRepository {
  public constructor(private readonly prisma: PrismaService) {}

  public async findPublishedById(taxYearId: string): Promise<TaxDataset | null> {
    const value = await this.prisma.taxYear.findUnique({
      where: { id: taxYearId },
      include: {
        taxBrackets: { orderBy: { sortOrder: 'asc' } },
        deductionRules: { orderBy: { sortOrder: 'asc' } },
      },
    });
    if (!value) return null;
    return {
      id: value.id,
      countryCode: value.countryCode,
      currency: value.currency,
      ruleVersion: value.ruleVersion,
      status: value.status,
      requireContiguousBrackets: value.requireContiguousBrackets,
      taxability: {
        baseSalary: value.baseSalaryTaxable,
        bonus: value.bonusTaxable,
        commission: value.commissionTaxable,
        employerContribution: value.employerContributionTaxable,
        benefits: value.benefitsTaxable,
      },
      brackets: value.taxBrackets.map((bracket) => ({
        lowerBound: bracket.lowerBound.toString(),
        upperBound: bracket.upperBound?.toString() ?? null,
        ratePercent: bracket.ratePercent.toString(),
        sortOrder: bracket.sortOrder,
      })),
      deductions: value.deductionRules.map((rule) => ({
        name: rule.name,
        kind: rule.kind,
        ratePercent: rule.ratePercent?.toString(),
        flatAmount: rule.flatAmount?.toString(),
        capAmount: rule.capAmount?.toString(),
        taxableBasis: rule.taxableBasis,
        active: rule.active,
      })),
    };
  }
}
