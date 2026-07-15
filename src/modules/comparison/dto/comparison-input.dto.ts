import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length, ValidateNested } from 'class-validator';

import { OfferInputDto } from '../../calculation/dto/offer-input.dto';
import type { ComparisonInput } from '../domain/comparison.types';

export class ComparisonInputDto implements ComparisonInput {
  @ApiProperty({ type: OfferInputDto })
  @ValidateNested()
  @Type(() => OfferInputDto)
  public offerA!: OfferInputDto;

  @ApiProperty({ type: OfferInputDto })
  @ValidateNested()
  @Type(() => OfferInputDto)
  public offerB!: OfferInputDto;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  public comparisonCurrency?: string;

  @ApiPropertyOptional({ enum: ['A', 'B'], default: 'B' })
  @IsOptional()
  @IsIn(['A', 'B'])
  public breakEvenTarget?: 'A' | 'B';
}
