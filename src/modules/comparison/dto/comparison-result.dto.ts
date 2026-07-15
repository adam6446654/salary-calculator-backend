import { ApiProperty } from '@nestjs/swagger';

import { CalculationResultDto } from '../../calculation/dto/calculation-result.dto';

class BreakEvenResponseDto {
  @ApiProperty({ enum: ['A', 'B'] }) public targetOffer!: 'A' | 'B';
  @ApiProperty({ nullable: true, example: '96200.00' }) public salary!: string | null;
  @ApiProperty() public salaryFrequency!: string;
  @ApiProperty({ example: 'USD' }) public currency!: string;
  @ApiProperty() public converged!: boolean;
  @ApiProperty() public iterations!: number;
  @ApiProperty() public lowerBound!: string;
  @ApiProperty() public upperBound!: string;
  @ApiProperty() public tolerance!: string;
  @ApiProperty({ nullable: true }) public warning!: string | null;
}

class SummaryReasonResponseDto {
  @ApiProperty() public code!: string;
  @ApiProperty() public metric!: string;
  @ApiProperty() public difference!: string;
  @ApiProperty() public text!: string;
}

export class ComparisonResultDto {
  @ApiProperty({ example: 'USD' }) public comparisonCurrency!: string;
  @ApiProperty({ type: CalculationResultDto }) public offerA!: CalculationResultDto;
  @ApiProperty({ type: CalculationResultDto }) public offerB!: CalculationResultDto;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'string' } })
  public normalizedOfferA!: Record<string, string>;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'string' } })
  public normalizedOfferB!: Record<string, string>;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'string' } })
  public deltas!: Record<string, string>;
  @ApiProperty({ type: 'object', nullable: true, additionalProperties: true })
  public exchangeRate!: object | null;
  @ApiProperty({ type: 'array', items: { type: 'object', additionalProperties: true } })
  public exchangeRates!: object[];
  @ApiProperty({ type: BreakEvenResponseDto }) public breakEven!: BreakEvenResponseDto;
  @ApiProperty() public summary!: string;
  @ApiProperty({ type: [SummaryReasonResponseDto] }) public reasons!: SummaryReasonResponseDto[];
  @ApiProperty({ type: [String] }) public warnings!: string[];
}
