import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, IsUUID, Length, Matches } from 'class-validator';

import {
  SALARY_FREQUENCIES,
  type OfferInput,
  type SalaryFrequency,
} from '../domain/calculation.types';

const DECIMAL_PATTERN = /^(?:0|[1-9]\d*)(?:\.\d{1,12})?$/;
const toStringValue = ({ value }: { value: unknown }): unknown =>
  typeof value === 'number' || typeof value === 'string' ? String(value) : value;

export class OfferInputDto implements OfferInput {
  @ApiProperty({
    example: '90000.00',
    description: 'Decimal string preferred; JSON numbers are normalized immediately.',
  })
  @Transform(toStringValue)
  @Matches(DECIMAL_PATTERN)
  public salary!: string;

  @ApiProperty({ enum: SALARY_FREQUENCIES })
  @IsIn(SALARY_FREQUENCIES)
  public salaryFrequency!: SalaryFrequency;

  @ApiProperty({ example: 'US' })
  @IsString()
  @Length(2, 2)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  public countryCode!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  public taxYearId!: string;

  @ApiProperty({ example: 'USD' })
  @IsString()
  @Length(3, 3)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  public currency!: string;

  @ApiProperty({ example: '40' })
  @Transform(toStringValue)
  @Matches(DECIMAL_PATTERN)
  public weeklyHours!: string;

  @ApiProperty({ example: '5' })
  @Transform(toStringValue)
  @Matches(DECIMAL_PATTERN)
  public workingDaysPerWeek!: string;

  @ApiProperty({ example: '52' })
  @Transform(toStringValue)
  @Matches(DECIMAL_PATTERN)
  public workingWeeksPerYear!: string;

  @ApiPropertyOptional({ default: '0' })
  @IsOptional()
  @Transform(toStringValue)
  @Matches(DECIMAL_PATTERN)
  public expectedOvertimeHoursPerYear?: string;

  @ApiPropertyOptional({ default: '0' })
  @IsOptional()
  @Transform(toStringValue)
  @Matches(DECIMAL_PATTERN)
  public paidLeaveDays?: string;

  @ApiPropertyOptional({ default: '0' })
  @IsOptional()
  @Transform(toStringValue)
  @Matches(DECIMAL_PATTERN)
  public commuteDaysPerWeek?: string;

  @ApiPropertyOptional({ default: '0' })
  @IsOptional()
  @Transform(toStringValue)
  @Matches(DECIMAL_PATTERN)
  public dailyRoundTripCommuteMinutes?: string;

  @ApiPropertyOptional({ default: '0' })
  @IsOptional()
  @Transform(toStringValue)
  @Matches(DECIMAL_PATTERN)
  public commuteCostPerDay?: string;

  @ApiPropertyOptional({ default: '0' })
  @IsOptional()
  @Transform(toStringValue)
  @Matches(DECIMAL_PATTERN)
  public bonusAnnual?: string;

  @ApiPropertyOptional({ default: '0' })
  @IsOptional()
  @Transform(toStringValue)
  @Matches(DECIMAL_PATTERN)
  public commissionAnnual?: string;

  @ApiPropertyOptional({ default: '0' })
  @IsOptional()
  @Transform(toStringValue)
  @Matches(DECIMAL_PATTERN)
  public employerContributionPercent?: string;

  @ApiPropertyOptional({ default: '0' })
  @IsOptional()
  @Transform(toStringValue)
  @Matches(DECIMAL_PATTERN)
  public otherBenefitsAnnualValue?: string;

  @ApiPropertyOptional({ default: '100' })
  @IsOptional()
  @Transform(toStringValue)
  @Matches(DECIMAL_PATTERN)
  public usableBenefitPercent?: string;

  @ApiPropertyOptional({ default: '0' })
  @IsOptional()
  @Transform(toStringValue)
  @Matches(DECIMAL_PATTERN)
  public workRelatedExpensesAnnual?: string;
}
