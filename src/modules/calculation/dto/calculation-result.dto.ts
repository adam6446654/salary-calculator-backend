import { ApiProperty } from '@nestjs/swagger';

class SalaryEquivalentsDto {
  @ApiProperty({ example: '90000.00' }) public annual!: string;
  @ApiProperty({ example: '7500.00' }) public monthly!: string;
  @ApiProperty({ example: '1730.77' }) public weekly!: string;
  @ApiProperty({ example: '346.15' }) public daily!: string;
  @ApiProperty({ example: '43.27' }) public hourly!: string;
}

export class CalculationResultDto {
  @ApiProperty({ example: 'US' }) public countryCode!: string;
  @ApiProperty({ format: 'uuid' }) public taxYearId!: string;
  @ApiProperty({ example: 1 }) public taxRuleVersion!: number;
  @ApiProperty({ example: 'USD' }) public currency!: string;
  @ApiProperty({ example: '90000.00' }) public baseAnnualSalary!: string;
  @ApiProperty({ type: SalaryEquivalentsDto }) public salaryEquivalents!: SalaryEquivalentsDto;
  @ApiProperty({ example: '5000.00' }) public bonusAnnual!: string;
  @ApiProperty({ example: '0.00' }) public commissionAnnual!: string;
  @ApiProperty({ example: '95000.00' }) public grossAnnualCashIncome!: string;
  @ApiProperty({ example: '95000.00' }) public taxableIncome!: string;
  @ApiProperty({ example: '18700.00' }) public estimatedIncomeTaxAnnual!: string;
  @ApiProperty({ example: '5000.00' }) public mandatoryDeductionsAnnual!: string;
  @ApiProperty({ example: '71300.00' }) public netAnnualIncome!: string;
  @ApiProperty({ example: '5941.67' }) public netMonthlyIncome!: string;
  @ApiProperty({ example: '3600.00' }) public employerContributionAnnual!: string;
  @ApiProperty({ example: '2400.00' }) public otherBenefitsAnnualValue!: string;
  @ApiProperty({ example: '2400.00' }) public usableBenefitValueAnnual!: string;
  @ApiProperty({ example: '101000.00' }) public totalCompensationAnnual!: string;
  @ApiProperty({ example: '260.0000' }) public scheduledWorkingDays!: string;
  @ApiProperty({ example: '240.0000' }) public actualWorkingDays!: string;
  @ApiProperty({ example: '1920.0000' }) public annualWorkingHours!: string;
  @ApiProperty({ example: '60.0000' }) public annualOvertimeHours!: string;
  @ApiProperty({ example: '160.0000' }) public annualCommuteHours!: string;
  @ApiProperty({ example: '1920.00' }) public annualCommuteCost!: string;
  @ApiProperty({ example: '600.00' }) public workRelatedExpensesAnnual!: string;
  @ApiProperty({ example: '2140.0000' }) public totalCommittedTimeHours!: string;
  @ApiProperty({ example: '74780.00' }) public adjustedAnnualValue!: string;
  @ApiProperty({ example: '47.20' }) public grossEffectiveHourlyValue!: string;
  @ApiProperty({ example: '34.94' }) public netEffectiveHourlyValue!: string;
  @ApiProperty() public estimatedTaxDisclaimer!: string;
  @ApiProperty({ type: [String] }) public warnings!: string[];
}
