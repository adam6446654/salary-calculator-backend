import type Decimal from 'decimal.js';

import type { TaxComponents, TaxResult } from '../../calculation/domain/calculation.types';

export type TaxableBasis =
  | 'BASE_SALARY'
  | 'BONUS'
  | 'COMMISSION'
  | 'EMPLOYER_CONTRIBUTION'
  | 'BENEFITS'
  | 'GROSS_TAXABLE_INCOME';

export interface TaxBracketRule {
  lowerBound: Decimal.Value;
  upperBound: Decimal.Value | null;
  ratePercent: Decimal.Value;
  sortOrder: number;
}

export interface DeductionRuleDefinition {
  name: string;
  kind: 'PERCENTAGE' | 'FLAT';
  ratePercent?: Decimal.Value | null;
  flatAmount?: Decimal.Value | null;
  capAmount?: Decimal.Value | null;
  taxableBasis: TaxableBasis;
  active: boolean;
}

export interface TaxDataset {
  id: string;
  countryCode: string;
  currency: string;
  ruleVersion: number;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  requireContiguousBrackets: boolean;
  taxability: {
    baseSalary: boolean;
    bonus: boolean;
    commission: boolean;
    employerContribution: boolean;
    benefits: boolean;
  };
  brackets: TaxBracketRule[];
  deductions: DeductionRuleDefinition[];
}

export interface TaxEngine {
  calculate(taxYearId: string, countryCode: string, components: TaxComponents): Promise<TaxResult>;
}

export interface TaxDatasetRepository {
  findPublishedById(taxYearId: string): Promise<TaxDataset | null>;
}
