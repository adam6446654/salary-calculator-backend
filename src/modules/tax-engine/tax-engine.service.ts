import { Inject, Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';

import { decimal, ONE_HUNDRED, ZERO } from '../../common/financial/decimal';
import type { TaxComponents, TaxResult } from '../calculation/domain/calculation.types';
import type {
  DeductionRuleDefinition,
  TaxDatasetRepository,
  TaxEngine,
  TaxableBasis,
} from './domain/tax.types';
import { InvalidTaxDatasetError, TaxDatasetNotFoundError } from './tax-errors';
import { TaxDatasetValidator } from './tax-dataset-validator';

export const TAX_DATASET_REPOSITORY = Symbol('TAX_DATASET_REPOSITORY');

@Injectable()
export class TaxEngineService implements TaxEngine {
  public constructor(
    @Inject(TAX_DATASET_REPOSITORY) private readonly repository: TaxDatasetRepository,
    private readonly validator: TaxDatasetValidator,
  ) {}

  public async calculate(
    taxYearId: string,
    countryCode: string,
    components: TaxComponents,
  ): Promise<TaxResult> {
    const dataset = await this.repository.findPublishedById(taxYearId);
    if (!dataset || dataset.countryCode !== countryCode || dataset.status !== 'PUBLISHED') {
      throw new TaxDatasetNotFoundError(taxYearId);
    }
    const issues = this.validator.validateBrackets(
      dataset.brackets,
      dataset.requireContiguousBrackets,
    );
    if (issues.length > 0) throw new InvalidTaxDatasetError(issues);

    const taxableIncome = [
      dataset.taxability.baseSalary ? components.baseSalary : ZERO,
      dataset.taxability.bonus ? components.bonus : ZERO,
      dataset.taxability.commission ? components.commission : ZERO,
      dataset.taxability.employerContribution ? components.employerContribution : ZERO,
      dataset.taxability.benefits ? components.benefits : ZERO,
    ].reduce((sum, value) => sum.plus(value), ZERO);

    const estimatedIncomeTax = [...dataset.brackets]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .reduce((tax, bracket) => {
        const lower = decimal(bracket.lowerBound);
        if (taxableIncome.lte(lower)) return tax;
        const upper =
          bracket.upperBound === null
            ? taxableIncome
            : Decimal.min(taxableIncome, decimal(bracket.upperBound));
        const taxableInBand = Decimal.max(upper.minus(lower), ZERO);
        return tax.plus(taxableInBand.times(decimal(bracket.ratePercent)).div(ONE_HUNDRED));
      }, ZERO);

    const bases: Record<TaxableBasis, Decimal> = {
      BASE_SALARY: components.baseSalary,
      BONUS: components.bonus,
      COMMISSION: components.commission,
      EMPLOYER_CONTRIBUTION: components.employerContribution,
      BENEFITS: components.benefits,
      GROSS_TAXABLE_INCOME: taxableIncome,
    };
    const mandatoryDeductions = dataset.deductions
      .filter((rule) => rule.active)
      .reduce(
        (sum, rule) => sum.plus(this.calculateDeduction(rule, bases[rule.taxableBasis])),
        ZERO,
      );

    return {
      taxableIncome,
      estimatedIncomeTax,
      mandatoryDeductions,
      taxYearId,
      ruleVersion: dataset.ruleVersion,
      warnings: [],
    };
  }

  private calculateDeduction(rule: DeductionRuleDefinition, basis: Decimal): Decimal {
    let result: Decimal;
    if (rule.kind === 'PERCENTAGE') {
      result = basis.times(decimal(rule.ratePercent ?? 0)).div(ONE_HUNDRED);
    } else {
      result = decimal(rule.flatAmount ?? 0);
    }
    if (rule.capAmount !== null && rule.capAmount !== undefined) {
      result = Decimal.min(result, decimal(rule.capAmount));
    }
    return Decimal.max(result, ZERO);
  }
}
