import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

import { OfferInputDto } from '../../calculation/dto/offer-input.dto';
import { ComparisonInputDto } from '../../comparison/dto/comparison-input.dto';

export class SaveCalculationDto {
  @ApiPropertyOptional({ maxLength: 150 })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  public label?: string;

  @ApiProperty({ type: OfferInputDto })
  @ValidateNested()
  @Type(() => OfferInputDto)
  public input!: OfferInputDto;
}

export class SaveComparisonDto {
  @ApiPropertyOptional({ maxLength: 150 })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  public label?: string;

  @ApiProperty({ type: ComparisonInputDto })
  @ValidateNested()
  @Type(() => ComparisonInputDto)
  public input!: ComparisonInputDto;
}

export class RenameDto {
  @ApiProperty({ minLength: 1, maxLength: 150 })
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  public label!: string;
}

export class SavedListQueryDto {
  @ApiPropertyOptional({ type: Number, default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  public page = 1;

  @ApiPropertyOptional({ type: Number, default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  public pageSize = 20;

  @ApiPropertyOptional({ type: String, maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  public search?: string;

  @ApiPropertyOptional({
    type: String,
    enum: ['createdAt', 'updatedAt', 'label'],
    default: 'updatedAt',
  })
  @IsOptional()
  @IsIn(['createdAt', 'updatedAt', 'label'])
  public sortBy: 'createdAt' | 'updatedAt' | 'label' = 'updatedAt';

  @ApiPropertyOptional({ type: String, enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  public sortOrder: 'asc' | 'desc' = 'desc';
}
