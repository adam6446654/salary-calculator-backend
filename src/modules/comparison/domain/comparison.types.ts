import type { CalculationResult, OfferInput } from '../../calculation/domain/calculation.types';

export const COMPARISON_METRICS = [
  'baseAnnualSalary',
  'grossAnnualCashIncome',
  'estimatedIncomeTaxAnnual',
  'mandatoryDeductionsAnnual',
  'netAnnualIncome',
  'totalCompensationAnnual',
  'adjustedAnnualValue',
  'annualCommuteCost',
  'workRelatedExpensesAnnual',
  'annualWorkingHours',
  'annualOvertimeHours',
  'annualCommuteHours',
  'totalCommittedTimeHours',
  'grossEffectiveHourlyValue',
  'netEffectiveHourlyValue',
  'actualWorkingDays',
] as const;

export type ComparisonMetric = (typeof COMPARISON_METRICS)[number];

export type SummaryReasonCode =
  | 'ADJUSTED_VALUE_HIGHER_A'
  | 'ADJUSTED_VALUE_HIGHER_B'
  | 'NET_INCOME_HIGHER_A'
  | 'NET_INCOME_HIGHER_B'
  | 'TOTAL_COMPENSATION_HIGHER_A'
  | 'TOTAL_COMPENSATION_HIGHER_B'
  | 'NET_HOURLY_HIGHER_A'
  | 'NET_HOURLY_HIGHER_B'
  | 'COMMITTED_TIME_LOWER_A'
  | 'COMMITTED_TIME_LOWER_B'
  | 'COMMUTE_TIME_LOWER_A'
  | 'COMMUTE_TIME_LOWER_B'
  | 'WORK_COSTS_LOWER_A'
  | 'WORK_COSTS_LOWER_B'
  | 'PAID_LEAVE_HIGHER_A'
  | 'PAID_LEAVE_HIGHER_B'
  | 'OFFERS_EQUIVALENT';

export interface SummaryReason {
  code: SummaryReasonCode;
  metric: string;
  difference: string;
  text: string;
}

export interface ComparisonInput {
  offerA: OfferInput;
  offerB: OfferInput;
  comparisonCurrency?: string;
  breakEvenTarget?: 'A' | 'B';
}

export interface BreakEvenResult {
  targetOffer: 'A' | 'B';
  salary: string | null;
  salaryFrequency: OfferInput['salaryFrequency'];
  currency: string;
  converged: boolean;
  iterations: number;
  lowerBound: string;
  upperBound: string;
  tolerance: string;
  warning: string | null;
}

export interface ComparisonResult {
  comparisonCurrency: string;
  offerA: CalculationResult;
  offerB: CalculationResult;
  normalizedOfferA: Record<ComparisonMetric, string>;
  normalizedOfferB: Record<ComparisonMetric, string>;
  deltas: Record<ComparisonMetric, string>;
  exchangeRate: {
    baseCurrency: string;
    targetCurrency: string;
    rate: string;
    source: string;
    fetchedAt: string;
    stale: boolean;
  } | null;
  exchangeRates: Array<{
    baseCurrency: string;
    targetCurrency: string;
    rate: string;
    source: string;
    fetchedAt: string;
    stale: boolean;
  }>;
  breakEven: BreakEvenResult;
  summary: string;
  reasons: SummaryReason[];
  warnings: string[];
}
