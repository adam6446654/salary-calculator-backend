import type Decimal from 'decimal.js';

export const SALARY_FREQUENCIES = ['hourly', 'daily', 'weekly', 'monthly', 'annual'] as const;
export type SalaryFrequency = (typeof SALARY_FREQUENCIES)[number];

export interface OfferInput {
  salary: Decimal.Value;
  salaryFrequency: SalaryFrequency;
  countryCode: string;
  taxYearId: string;
  currency: string;
  weeklyHours: Decimal.Value;
  workingDaysPerWeek: Decimal.Value;
  workingWeeksPerYear: Decimal.Value;
  expectedOvertimeHoursPerYear?: Decimal.Value;
  paidLeaveDays?: Decimal.Value;
  commuteDaysPerWeek?: Decimal.Value;
  dailyRoundTripCommuteMinutes?: Decimal.Value;
  commuteCostPerDay?: Decimal.Value;
  bonusAnnual?: Decimal.Value;
  commissionAnnual?: Decimal.Value;
  employerContributionPercent?: Decimal.Value;
  otherBenefitsAnnualValue?: Decimal.Value;
  usableBenefitPercent?: Decimal.Value;
  workRelatedExpensesAnnual?: Decimal.Value;
}

export interface TaxComponents {
  baseSalary: Decimal;
  bonus: Decimal;
  commission: Decimal;
  employerContribution: Decimal;
  benefits: Decimal;
}

export interface TaxResult {
  taxableIncome: Decimal;
  estimatedIncomeTax: Decimal;
  mandatoryDeductions: Decimal;
  taxYearId: string;
  ruleVersion: number;
  warnings: string[];
}

export interface CalculationResultInternal {
  countryCode: string;
  taxYearId: string;
  taxRuleVersion: number;
  currency: string;
  baseAnnualSalary: Decimal;
  salaryEquivalents: {
    annual: Decimal;
    monthly: Decimal;
    weekly: Decimal;
    daily: Decimal;
    hourly: Decimal;
  };
  bonusAnnual: Decimal;
  commissionAnnual: Decimal;
  grossAnnualCashIncome: Decimal;
  taxableIncome: Decimal;
  estimatedIncomeTaxAnnual: Decimal;
  mandatoryDeductionsAnnual: Decimal;
  netAnnualIncome: Decimal;
  netMonthlyIncome: Decimal;
  employerContributionAnnual: Decimal;
  otherBenefitsAnnualValue: Decimal;
  usableBenefitValueAnnual: Decimal;
  totalCompensationAnnual: Decimal;
  scheduledWorkingDays: Decimal;
  actualWorkingDays: Decimal;
  annualWorkingHours: Decimal;
  annualOvertimeHours: Decimal;
  annualCommuteHours: Decimal;
  annualCommuteCost: Decimal;
  workRelatedExpensesAnnual: Decimal;
  totalCommittedTimeHours: Decimal;
  adjustedAnnualValue: Decimal;
  grossEffectiveHourlyValue: Decimal;
  netEffectiveHourlyValue: Decimal;
  warnings: string[];
}

export interface CalculationResult {
  countryCode: string;
  taxYearId: string;
  taxRuleVersion: number;
  currency: string;
  baseAnnualSalary: string;
  salaryEquivalents: Record<SalaryFrequency, string>;
  bonusAnnual: string;
  commissionAnnual: string;
  grossAnnualCashIncome: string;
  taxableIncome: string;
  estimatedIncomeTaxAnnual: string;
  mandatoryDeductionsAnnual: string;
  netAnnualIncome: string;
  netMonthlyIncome: string;
  employerContributionAnnual: string;
  otherBenefitsAnnualValue: string;
  usableBenefitValueAnnual: string;
  totalCompensationAnnual: string;
  scheduledWorkingDays: string;
  actualWorkingDays: string;
  annualWorkingHours: string;
  annualOvertimeHours: string;
  annualCommuteHours: string;
  annualCommuteCost: string;
  workRelatedExpensesAnnual: string;
  totalCommittedTimeHours: string;
  adjustedAnnualValue: string;
  grossEffectiveHourlyValue: string;
  netEffectiveHourlyValue: string;
  estimatedTaxDisclaimer: string;
  warnings: string[];
}
