import { ProviderKind } from '@prisma/client';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Matches,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class ProviderKeyParamDto {
  @ApiProperty({ pattern: '^[a-z][a-z0-9_]{1,99}$' })
  @IsString()
  @Matches(/^[a-z][a-z0-9_]{1,99}$/)
  public key!: string;
}

export class UpsertProviderConfigurationDto {
  @ApiProperty({ enum: ProviderKind })
  @IsEnum(ProviderKind)
  public kind!: ProviderKind;

  @ApiProperty({ maxLength: 150 })
  @IsString()
  @MaxLength(150)
  public displayName!: string;

  @ApiProperty() @IsBoolean() public enabled!: boolean;

  @ApiProperty({ type: [String], maxItems: 30 })
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  public capabilities!: string[];

  @ApiPropertyOptional({ type: Number, minimum: 1000, maximum: 120000, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1000)
  @Max(120000)
  public timeoutMs?: number | null;

  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 100000, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100000)
  public dailyRequestLimit?: number | null;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  public publicMetadata?: Record<string, unknown>;
}

export class ProviderConfigurationResponseDto {
  @ApiProperty({ format: 'uuid' }) public id!: string;
  @ApiProperty() public key!: string;
  @ApiProperty({ enum: ProviderKind }) public kind!: ProviderKind;
  @ApiProperty() public displayName!: string;
  @ApiProperty() public enabled!: boolean;
  @ApiProperty({ type: [String] }) public capabilities!: string[];
  @ApiPropertyOptional({ type: Number, nullable: true }) public timeoutMs?: number | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) public dailyRequestLimit?: number | null;
  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  public publicMetadata?: object;
  @ApiPropertyOptional({ type: () => ProviderHealthResponseDto, nullable: true })
  public latestHealth?: ProviderHealthResponseDto | null;
}

export class ProviderHealthResponseDto {
  @ApiProperty({ format: 'uuid' }) public id!: string;
  @ApiProperty() public status!: string;
  @ApiPropertyOptional({ type: Number, nullable: true }) public latencyMs?: number | null;
  @ApiPropertyOptional({ nullable: true }) public errorCode?: string | null;
  @ApiProperty({ format: 'date-time' }) public checkedAt!: Date;
}

export class ProviderHealthListResponseDto {
  @ApiProperty({ type: [ProviderHealthResponseDto] }) public items!: ProviderHealthResponseDto[];
}

export class ProviderUsageQueryDto {
  @ApiPropertyOptional({ type: Number, default: 30, minimum: 1, maximum: 90 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  public days: number = 30;
}

export class ProviderUsageResponseDto {
  @ApiProperty() public requestCount!: number;
  @ApiProperty() public inputUnits!: number;
  @ApiProperty() public outputUnits!: number;
  @ApiProperty({ description: 'Internal estimate derived from recorded provider usage' })
  public estimatedCostUsd!: string;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'number' } })
  public outcomes!: Record<string, number>;
  @ApiProperty({ format: 'date-time' }) public since!: Date;
}

export class ProviderConfigurationListResponseDto {
  @ApiProperty({ type: [ProviderConfigurationResponseDto] })
  public items!: ProviderConfigurationResponseDto[];
}
