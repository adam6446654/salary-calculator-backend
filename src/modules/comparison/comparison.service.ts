import { Inject, Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';

import { decimal, exchangeRate, money, quantity, ZERO } from '../../common/financial/decimal';
import { CalculationService } from '../calculation/calculation.service';
import type {
  CalculationResultInternal,
  OfferInput,
} from '../calculation/domain/calculation.types';
import type { CurrencyConverter, CurrencyConversion } from '../currency/domain/currency.types';
import {
  COMPARISON_METRICS,
  type BreakEvenResult,
  type ComparisonInput,
  type ComparisonMetric,
  type ComparisonResult,
  type SummaryReason,
  type SummaryReasonCode,
} from './domain/comparison.types';

export const CURRENCY_CONVERTER = Symbol('CURRENCY_CONVERTER');

const MONEY_METRICS = new Set<ComparisonMetric>([
  'baseAnnualSalary',
  'grossAnnualCashIncome',
  'estimatedIncomeTaxAnnual',
  'mandatoryDeductionsAnnual',
  'netAnnualIncome',
  'totalCompensationAnnual',
  'adjustedAnnualValue',
  'annualCommuteCost',
  'workRelatedExpensesAnnual',
  'grossEffectiveHourlyValue',
  'netEffectiveHourlyValue',
]);

@Injectable()
export class ComparisonService {
  public constructor(
    private readonly calculations: CalculationService,
    @Inject(CURRENCY_CONVERTER) private readonly currency: CurrencyConverter,
  ) {}

  public async compare(input: ComparisonInput): Promise<ComparisonResult> {
    const [offerA, offerB] = await Promise.all([
      this.calculations.calculateInternal(input.offerA),
      this.calculations.calculateInternal(input.offerB),
    ]);
    const comparisonCurrency = (input.comparisonCurrency ?? input.offerA.currency).toUpperCase();
    const [normalizedA, normalizedB] = await Promise.all([
      this.normalize(offerA, comparisonCurrency),
      this.normalize(offerB, comparisonCurrency),
    ]);
    const deltas = this.deltas(normalizedA.metrics, normalizedB.metrics);
    const paidLeaveDelta = decimal(input.offerA.paidLeaveDays).minus(
      decimal(input.offerB.paidLeaveDays),
    );
    const reasons = this.buildReasons(deltas, paidLeaveDelta, comparisonCurrency);
    const breakEven = await this.breakEven(input, offerA, offerB);
    const exchange = this.selectExchange(normalizedA.conversion, normalizedB.conversion);
    const exchangeRates = [normalizedA.conversion, normalizedB.conversion]
      .filter((conversion) => conversion.source !== 'same-currency')
      .map((conversion) => ({
        baseCurrency: conversion.baseCurrency,
        targetCurrency: conversion.targetCurrency,
        rate: exchangeRate(conversion.rate),
        source: conversion.source,
        fetchedAt: conversion.fetchedAt.toISOString(),
        stale: conversion.stale,
      }));
    const warnings = [
      ...new Set([
        ...offerA.warnings,
        ...offerB.warnings,
        ...normalizedA.conversion.warnings,
        ...normalizedB.conversion.warnings,
        ...(breakEven.warning ? [breakEven.warning] : []),
      ]),
    ];

    return {
      comparisonCurrency,
      offerA: this.calculations.serialize(offerA),
      offerB: this.calculations.serialize(offerB),
      normalizedOfferA: this.serializeMetrics(normalizedA.metrics),
      normalizedOfferB: this.serializeMetrics(normalizedB.metrics),
      deltas: this.serializeMetrics(deltas),
      exchangeRate:
        exchange.source === 'same-currency'
          ? null
          : {
              baseCurrency: exchange.baseCurrency,
              targetCurrency: exchange.targetCurrency,
              rate: exchangeRate(exchange.rate),
              source: exchange.source,
              fetchedAt: exchange.fetchedAt.toISOString(),
              stale: exchange.stale,
            },
      exchangeRates,
      breakEven,
      summary: reasons
        .slice(0, 5)
        .map((reason) => reason.text)
        .join(' '),
      reasons,
      warnings,
    };
  }

  private async normalize(
    result: CalculationResultInternal,
    targetCurrency: string,
  ): Promise<{ metrics: Record<ComparisonMetric, Decimal>; conversion: CurrencyConversion }> {
    const conversion = await this.currency.convert(1, result.currency, targetCurrency);
    const metrics = {} as Record<ComparisonMetric, Decimal>;
    for (const metric of COMPARISON_METRICS) {
      const value = result[metric];
      metrics[metric] = MONEY_METRICS.has(metric) ? value.times(conversion.rate) : value;
    }
    return { metrics, conversion };
  }

  private deltas(
    a: Record<ComparisonMetric, Decimal>,
    b: Record<ComparisonMetric, Decimal>,
  ): Record<ComparisonMetric, Decimal> {
    const result = {} as Record<ComparisonMetric, Decimal>;
    for (const metric of COMPARISON_METRICS) result[metric] = a[metric].minus(b[metric]);
    return result;
  }

  private serializeMetrics(
    metrics: Record<ComparisonMetric, Decimal>,
  ): Record<ComparisonMetric, string> {
    const result = {} as Record<ComparisonMetric, string>;
    for (const metric of COMPARISON_METRICS) {
      result[metric] = MONEY_METRICS.has(metric)
        ? money(metrics[metric])
        : quantity(metrics[metric]);
    }
    return result;
  }

  private buildReasons(
    deltas: Record<ComparisonMetric, Decimal>,
    paidLeaveDelta: Decimal,
    currency: string,
  ): SummaryReason[] {
    const candidates: SummaryReason[] = [];
    this.pushSignedReason(
      candidates,
      deltas.adjustedAnnualValue,
      'adjusted annual value',
      currency,
      'ADJUSTED_VALUE_HIGHER_A',
      'ADJUSTED_VALUE_HIGHER_B',
    );
    this.pushSignedReason(
      candidates,
      deltas.netAnnualIncome,
      'net annual income',
      currency,
      'NET_INCOME_HIGHER_A',
      'NET_INCOME_HIGHER_B',
    );
    this.pushSignedReason(
      candidates,
      deltas.totalCompensationAnnual,
      'total compensation',
      currency,
      'TOTAL_COMPENSATION_HIGHER_A',
      'TOTAL_COMPENSATION_HIGHER_B',
    );
    this.pushSignedReason(
      candidates,
      deltas.netEffectiveHourlyValue,
      'net effective hourly value',
      currency,
      'NET_HOURLY_HIGHER_A',
      'NET_HOURLY_HIGHER_B',
    );
    this.pushLowerReason(
      candidates,
      deltas.totalCommittedTimeHours,
      'committed hours per year',
      'COMMITTED_TIME_LOWER_A',
      'COMMITTED_TIME_LOWER_B',
    );
    this.pushLowerReason(
      candidates,
      deltas.annualCommuteHours,
      'commute hours per year',
      'COMMUTE_TIME_LOWER_A',
      'COMMUTE_TIME_LOWER_B',
    );
    const costDelta = deltas.annualCommuteCost.plus(deltas.workRelatedExpensesAnnual);
    this.pushLowerReason(
      candidates,
      costDelta,
      `annual work costs (${currency})`,
      'WORK_COSTS_LOWER_A',
      'WORK_COSTS_LOWER_B',
    );
    this.pushSignedReason(
      candidates,
      paidLeaveDelta,
      'paid leave days',
      '',
      'PAID_LEAVE_HIGHER_A',
      'PAID_LEAVE_HIGHER_B',
      false,
    );
    if (candidates.length === 0) {
      return [
        {
          code: 'OFFERS_EQUIVALENT',
          metric: 'all',
          difference: '0.00',
          text: 'The offers are equivalent on the measured values.',
        },
      ];
    }
    return candidates;
  }

  private pushSignedReason(
    reasons: SummaryReason[],
    difference: Decimal,
    metric: string,
    unit: string,
    positiveCode: SummaryReasonCode,
    negativeCode: SummaryReasonCode,
    currencyValue = true,
  ): void {
    if (difference.isZero()) return;
    const winner = difference.isPositive() ? 'Offer A' : 'Offer B';
    const absolute = difference.abs();
    const display = currencyValue ? `${unit} ${money(absolute)}` : `${quantity(absolute)} ${unit}`;
    reasons.push({
      code: difference.isPositive() ? positiveCode : negativeCode,
      metric,
      difference: currencyValue ? money(difference) : quantity(difference),
      text: `${winner} has ${display} more in ${metric}.`,
    });
  }

  private pushLowerReason(
    reasons: SummaryReason[],
    difference: Decimal,
    metric: string,
    lowerACode: SummaryReasonCode,
    lowerBCode: SummaryReasonCode,
  ): void {
    if (difference.isZero()) return;
    const winner = difference.isNegative() ? 'Offer A' : 'Offer B';
    reasons.push({
      code: difference.isNegative() ? lowerACode : lowerBCode,
      metric,
      difference: quantity(difference),
      text: `${winner} requires ${quantity(difference.abs())} fewer ${metric}.`,
    });
  }

  private async breakEven(
    input: ComparisonInput,
    offerA: CalculationResultInternal,
    offerB: CalculationResultInternal,
  ): Promise<BreakEvenResult> {
    const targetOffer = input.breakEvenTarget ?? 'B';
    const searchedInput = targetOffer === 'B' ? input.offerB : input.offerA;
    const referenceResult = targetOffer === 'B' ? offerA : offerB;
    const referenceInSearchCurrency = await this.currency.convert(
      referenceResult.adjustedAnnualValue,
      referenceResult.currency,
      searchedInput.currency,
    );
    const desired = referenceInSearchCurrency.amount;
    let lower = ZERO;
    let upper = Decimal.max(decimal(searchedInput.salary).times(4), new Decimal(1));
    const tolerance = new Decimal('0.01');
    const maxIterations = 50;

    const evaluate = async (salary: Decimal): Promise<Decimal> => {
      const result = await this.calculations.calculateInternal({
        ...searchedInput,
        salary: salary.toFixed(),
      });
      return result.adjustedAnnualValue.minus(desired);
    };

    let upperValue = await evaluate(upper);
    let expansion = 0;
    while (upperValue.isNegative() && expansion < 16) {
      upper = upper.times(2);
      upperValue = await evaluate(upper);
      expansion += 1;
    }
    const fixedUpper = upper;
    if (upperValue.isNegative()) {
      return this.breakEvenFailure(
        targetOffer,
        searchedInput,
        lower,
        fixedUpper,
        tolerance,
        0,
        'BREAK_EVEN_NO_VALID_BOUND',
      );
    }

    for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
      const midpoint = lower.plus(upper).div(2);
      const difference = await evaluate(midpoint);
      if (difference.abs().lte(tolerance)) {
        return {
          targetOffer,
          salary: money(midpoint),
          salaryFrequency: searchedInput.salaryFrequency,
          currency: searchedInput.currency.toUpperCase(),
          converged: true,
          iterations: iteration,
          lowerBound: money(ZERO),
          upperBound: money(fixedUpper),
          tolerance: money(tolerance),
          warning: null,
        };
      }
      if (difference.isNegative()) lower = midpoint;
      else upper = midpoint;
    }
    return this.breakEvenFailure(
      targetOffer,
      searchedInput,
      ZERO,
      fixedUpper,
      tolerance,
      maxIterations,
      'BREAK_EVEN_NON_CONVERGENCE',
    );
  }

  private breakEvenFailure(
    targetOffer: 'A' | 'B',
    input: OfferInput,
    lower: Decimal,
    upper: Decimal,
    tolerance: Decimal,
    iterations: number,
    warning: string,
  ): BreakEvenResult {
    return {
      targetOffer,
      salary: null,
      salaryFrequency: input.salaryFrequency,
      currency: input.currency.toUpperCase(),
      converged: false,
      iterations,
      lowerBound: money(lower),
      upperBound: money(upper),
      tolerance: money(tolerance),
      warning,
    };
  }

  private selectExchange(a: CurrencyConversion, b: CurrencyConversion): CurrencyConversion {
    return a.source !== 'same-currency' ? a : b;
  }
}
