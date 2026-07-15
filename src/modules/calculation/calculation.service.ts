import { Inject, Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';

import { decimal, money, ONE_HUNDRED, quantity } from '../../common/financial/decimal';
import type { TaxEngine } from '../tax-engine/domain/tax.types';
import { InvalidCalculationInputError } from './calculation-errors';
import type {
  CalculationResult,
  CalculationResultInternal,
  OfferInput,
  TaxComponents,
} from './domain/calculation.types';

export const TAX_ENGINE = Symbol('TAX_ENGINE');
const TAX_DISCLAIMER =
  'Tax and mandatory deduction figures are estimates, not tax, legal, or financial advice.';

@Injectable()
export class CalculationService {
  public constructor(@Inject(TAX_ENGINE) private readonly taxEngine: TaxEngine) {}

  public async calculateInternal(input: OfferInput): Promise<CalculationResultInternal> {
    this.validate(input);
    const salary = decimal(input.salary);
    const weeklyHours = decimal(input.weeklyHours);
    const workingDays = decimal(input.workingDaysPerWeek);
    const workingWeeks = decimal(input.workingWeeksPerYear);
    const paidLeave = decimal(input.paidLeaveDays);
    const overtime = decimal(input.expectedOvertimeHoursPerYear);
    const bonus = decimal(input.bonusAnnual);
    const commission = decimal(input.commissionAnnual);
    const benefits = decimal(input.otherBenefitsAnnualValue);
    const employerPercent = decimal(input.employerContributionPercent);
    const usableBenefitPercent = decimal(input.usableBenefitPercent, 100);

    const baseAnnualSalary = this.annualizeSalary(
      input,
      salary,
      weeklyHours,
      workingDays,
      workingWeeks,
    );
    const employerContribution = baseAnnualSalary.times(employerPercent).div(ONE_HUNDRED);
    const grossAnnualCashIncome = baseAnnualSalary.plus(bonus).plus(commission);
    const taxComponents: TaxComponents = {
      baseSalary: baseAnnualSalary,
      bonus,
      commission,
      employerContribution,
      benefits,
    };
    const tax = await this.taxEngine.calculate(
      input.taxYearId,
      input.countryCode.toUpperCase(),
      taxComponents,
    );
    const netAnnualIncome = grossAnnualCashIncome
      .minus(tax.estimatedIncomeTax)
      .minus(tax.mandatoryDeductions);
    const totalCompensationAnnual = grossAnnualCashIncome.plus(employerContribution).plus(benefits);

    const scheduledWorkingDays = workingDays.times(workingWeeks);
    const actualWorkingDays = scheduledWorkingDays.minus(paidLeave);
    const annualWorkingHours = weeklyHours.div(workingDays).times(actualWorkingDays);
    const actualWorkingRatio = actualWorkingDays.div(scheduledWorkingDays);
    const commuteDays = decimal(input.commuteDaysPerWeek);
    const commuteMinutes = decimal(input.dailyRoundTripCommuteMinutes);
    const commuteCostPerDay = decimal(input.commuteCostPerDay);
    const annualCommuteDays = commuteDays.times(workingWeeks).times(actualWorkingRatio);
    const annualCommuteHours = commuteMinutes.div(60).times(annualCommuteDays);
    const annualCommuteCost = commuteCostPerDay.times(annualCommuteDays);
    const workExpenses = decimal(input.workRelatedExpensesAnnual);
    const totalCommittedTimeHours = annualWorkingHours.plus(overtime).plus(annualCommuteHours);
    if (totalCommittedTimeHours.lte(0)) {
      throw new InvalidCalculationInputError(
        'totalCommittedTimeHours',
        'Total committed time must be greater than zero',
      );
    }
    const usableBenefitValue = benefits.times(usableBenefitPercent).div(ONE_HUNDRED);
    const adjustedAnnualValue = netAnnualIncome
      .plus(employerContribution)
      .plus(usableBenefitValue)
      .minus(annualCommuteCost)
      .minus(workExpenses);

    return {
      countryCode: input.countryCode.toUpperCase(),
      taxYearId: input.taxYearId,
      taxRuleVersion: tax.ruleVersion,
      currency: input.currency.toUpperCase(),
      baseAnnualSalary,
      salaryEquivalents: {
        annual: baseAnnualSalary,
        monthly: baseAnnualSalary.div(12),
        weekly: baseAnnualSalary.div(workingWeeks),
        daily: baseAnnualSalary.div(workingWeeks.times(workingDays)),
        hourly: baseAnnualSalary.div(workingWeeks.times(weeklyHours)),
      },
      bonusAnnual: bonus,
      commissionAnnual: commission,
      grossAnnualCashIncome,
      taxableIncome: tax.taxableIncome,
      estimatedIncomeTaxAnnual: tax.estimatedIncomeTax,
      mandatoryDeductionsAnnual: tax.mandatoryDeductions,
      netAnnualIncome,
      netMonthlyIncome: netAnnualIncome.div(12),
      employerContributionAnnual: employerContribution,
      otherBenefitsAnnualValue: benefits,
      usableBenefitValueAnnual: usableBenefitValue,
      totalCompensationAnnual,
      scheduledWorkingDays,
      actualWorkingDays,
      annualWorkingHours,
      annualOvertimeHours: overtime,
      annualCommuteHours,
      annualCommuteCost,
      workRelatedExpensesAnnual: workExpenses,
      totalCommittedTimeHours,
      adjustedAnnualValue,
      grossEffectiveHourlyValue: totalCompensationAnnual.div(totalCommittedTimeHours),
      netEffectiveHourlyValue: adjustedAnnualValue.div(totalCommittedTimeHours),
      warnings: [...tax.warnings],
    };
  }

  public async calculate(input: OfferInput): Promise<CalculationResult> {
    return this.serialize(await this.calculateInternal(input));
  }

  public serialize(result: CalculationResultInternal): CalculationResult {
    return {
      countryCode: result.countryCode,
      taxYearId: result.taxYearId,
      taxRuleVersion: result.taxRuleVersion,
      currency: result.currency,
      baseAnnualSalary: money(result.baseAnnualSalary),
      salaryEquivalents: {
        annual: money(result.salaryEquivalents.annual),
        monthly: money(result.salaryEquivalents.monthly),
        weekly: money(result.salaryEquivalents.weekly),
        daily: money(result.salaryEquivalents.daily),
        hourly: money(result.salaryEquivalents.hourly),
      },
      bonusAnnual: money(result.bonusAnnual),
      commissionAnnual: money(result.commissionAnnual),
      grossAnnualCashIncome: money(result.grossAnnualCashIncome),
      taxableIncome: money(result.taxableIncome),
      estimatedIncomeTaxAnnual: money(result.estimatedIncomeTaxAnnual),
      mandatoryDeductionsAnnual: money(result.mandatoryDeductionsAnnual),
      netAnnualIncome: money(result.netAnnualIncome),
      netMonthlyIncome: money(result.netMonthlyIncome),
      employerContributionAnnual: money(result.employerContributionAnnual),
      otherBenefitsAnnualValue: money(result.otherBenefitsAnnualValue),
      usableBenefitValueAnnual: money(result.usableBenefitValueAnnual),
      totalCompensationAnnual: money(result.totalCompensationAnnual),
      scheduledWorkingDays: quantity(result.scheduledWorkingDays),
      actualWorkingDays: quantity(result.actualWorkingDays),
      annualWorkingHours: quantity(result.annualWorkingHours),
      annualOvertimeHours: quantity(result.annualOvertimeHours),
      annualCommuteHours: quantity(result.annualCommuteHours),
      annualCommuteCost: money(result.annualCommuteCost),
      workRelatedExpensesAnnual: money(result.workRelatedExpensesAnnual),
      totalCommittedTimeHours: quantity(result.totalCommittedTimeHours),
      adjustedAnnualValue: money(result.adjustedAnnualValue),
      grossEffectiveHourlyValue: money(result.grossEffectiveHourlyValue),
      netEffectiveHourlyValue: money(result.netEffectiveHourlyValue),
      estimatedTaxDisclaimer: TAX_DISCLAIMER,
      warnings: result.warnings,
    };
  }

  private annualizeSalary(
    input: OfferInput,
    salary: Decimal,
    weeklyHours: Decimal,
    workingDays: Decimal,
    workingWeeks: Decimal,
  ): Decimal {
    switch (input.salaryFrequency) {
      case 'annual':
        return salary;
      case 'monthly':
        return salary.times(12);
      case 'weekly':
        return salary.times(workingWeeks);
      case 'daily':
        return salary.times(workingDays).times(workingWeeks);
      case 'hourly':
        return salary.times(weeklyHours).times(workingWeeks);
    }
  }

  private validate(input: OfferInput): void {
    const requiredPositive: Array<[string, Decimal.Value]> = [
      ['salary', input.salary],
      ['weeklyHours', input.weeklyHours],
      ['workingDaysPerWeek', input.workingDaysPerWeek],
      ['workingWeeksPerYear', input.workingWeeksPerYear],
    ];
    for (const [field, value] of requiredPositive) {
      if (!decimal(value).isFinite() || decimal(value).lte(0)) {
        throw new InvalidCalculationInputError(field, `${field} must be greater than zero`);
      }
    }
    if (decimal(input.weeklyHours).gt(168))
      throw new InvalidCalculationInputError(
        'weeklyHours',
        'Weekly hours must be between 1 and 168',
      );
    if (decimal(input.workingDaysPerWeek).gt(7))
      throw new InvalidCalculationInputError(
        'workingDaysPerWeek',
        'Working days must be between 1 and 7',
      );
    if (decimal(input.workingWeeksPerYear).gt(52))
      throw new InvalidCalculationInputError(
        'workingWeeksPerYear',
        'Working weeks must be between 1 and 52',
      );

    const nonNegative: Array<[string, Decimal.Value | undefined]> = [
      ['expectedOvertimeHoursPerYear', input.expectedOvertimeHoursPerYear],
      ['paidLeaveDays', input.paidLeaveDays],
      ['commuteDaysPerWeek', input.commuteDaysPerWeek],
      ['dailyRoundTripCommuteMinutes', input.dailyRoundTripCommuteMinutes],
      ['commuteCostPerDay', input.commuteCostPerDay],
      ['bonusAnnual', input.bonusAnnual],
      ['commissionAnnual', input.commissionAnnual],
      ['otherBenefitsAnnualValue', input.otherBenefitsAnnualValue],
      ['workRelatedExpensesAnnual', input.workRelatedExpensesAnnual],
    ];
    for (const [field, value] of nonNegative) {
      if (!decimal(value).isFinite() || decimal(value).isNegative()) {
        throw new InvalidCalculationInputError(field, `${field} cannot be negative`);
      }
    }
    const workingDays = decimal(input.workingDaysPerWeek);
    if (decimal(input.commuteDaysPerWeek).gt(workingDays)) {
      throw new InvalidCalculationInputError(
        'commuteDaysPerWeek',
        'Commute days cannot exceed working days',
      );
    }
    const scheduledDays = workingDays.times(decimal(input.workingWeeksPerYear));
    if (decimal(input.paidLeaveDays).gt(scheduledDays)) {
      throw new InvalidCalculationInputError(
        'paidLeaveDays',
        'Paid leave cannot exceed scheduled working days',
      );
    }
    for (const [field, value] of [
      ['employerContributionPercent', input.employerContributionPercent],
      ['usableBenefitPercent', input.usableBenefitPercent ?? 100],
    ] as const) {
      const percent = decimal(value);
      if (percent.lt(0) || percent.gt(100)) {
        throw new InvalidCalculationInputError(field, `${field} must be between 0 and 100`);
      }
    }
  }
}
