import { Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';

import type { TaxBracketRule } from './domain/tax.types';

@Injectable()
export class TaxDatasetValidator {
  public validateBrackets(brackets: TaxBracketRule[], requireContiguous = true): string[] {
    if (brackets.length === 0) return ['At least one tax bracket is required'];

    const ordered = [...brackets].sort((a, b) => a.sortOrder - b.sortOrder);
    const issues: string[] = [];

    ordered.forEach((bracket, index) => {
      const lower = new Decimal(bracket.lowerBound);
      const upper = bracket.upperBound === null ? null : new Decimal(bracket.upperBound);
      const rate = new Decimal(bracket.ratePercent);
      if (lower.isNegative()) issues.push(`Bracket ${index + 1} lower bound is negative`);
      if (upper !== null && upper.lte(lower))
        issues.push(`Bracket ${index + 1} upper bound must exceed lower bound`);
      if (rate.lt(0) || rate.gt(100))
        issues.push(`Bracket ${index + 1} rate must be between 0 and 100`);
      if (upper === null && index !== ordered.length - 1)
        issues.push('Only the final bracket may be open-ended');

      const next = ordered[index + 1];
      if (next && upper !== null) {
        const nextLower = new Decimal(next.lowerBound);
        if (nextLower.lt(upper)) issues.push(`Brackets ${index + 1} and ${index + 2} overlap`);
        if (requireContiguous && !nextLower.eq(upper))
          issues.push(`Gap between brackets ${index + 1} and ${index + 2}`);
      }
    });

    return [...new Set(issues)];
  }
}
