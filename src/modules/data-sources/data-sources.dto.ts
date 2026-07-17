import { DataSourceKind } from '@prisma/client';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
} from 'class-validator';

export class DataSourceKeyParamDto {
  @ApiProperty({ pattern: '^[a-z][a-z0-9_]{1,99}$' })
  @IsString()
  @Matches(/^[a-z][a-z0-9_]{1,99}$/)
  public key!: string;
}

export class UpsertDataSourceDto {
  @ApiProperty({ maxLength: 200 }) @IsString() @MaxLength(200) public name!: string;
  @ApiProperty({ enum: DataSourceKind }) @IsEnum(DataSourceKind) public kind!: DataSourceKind;
  @ApiProperty({ maxLength: 200 }) @IsString() @MaxLength(200) public authority!: string;

  @ApiPropertyOptional({ format: 'uri', maxLength: 1000 })
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true, require_tld: true })
  @MaxLength(1000)
  public sourceUrl?: string;

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  public licenseName?: string;

  @ApiPropertyOptional({ format: 'uri', maxLength: 1000 })
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true, require_tld: true })
  @MaxLength(1000)
  public licenseUrl?: string;

  @ApiProperty({ type: [String], maxItems: 250 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(250)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  public geographies!: string[];

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsDateString()
  public effectiveFrom?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsDateString()
  public effectiveTo?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  public refreshCadence?: string;

  @ApiProperty() @IsBoolean() public active!: boolean;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  public metadata?: Record<string, unknown>;
}

export class DataSourceResponseDto {
  @ApiProperty() public key!: string;
  @ApiProperty() public name!: string;
  @ApiProperty({ enum: DataSourceKind }) public kind!: DataSourceKind;
  @ApiProperty() public authority!: string;
  @ApiPropertyOptional({ type: String, format: 'uri', nullable: true })
  public sourceUrl!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) public licenseName!: string | null;
  @ApiPropertyOptional({ type: String, format: 'uri', nullable: true })
  public licenseUrl!: string | null;
  @ApiProperty({ type: [String] }) public geographies!: string[];
  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  public effectiveFrom!: string | null;
  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  public effectiveTo!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) public refreshCadence!: string | null;
  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  public lastCheckedAt!: string | null;
  @ApiProperty() public active!: boolean;
}

export class AdminDataSourceResponseDto extends DataSourceResponseDto {
  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  public metadata?: Record<string, unknown>;
}

export class AdminDataSourceListResponseDto {
  @ApiProperty({ type: [AdminDataSourceResponseDto] })
  public items!: AdminDataSourceResponseDto[];
}

export class DataSourceListResponseDto {
  @ApiProperty({ type: [DataSourceResponseDto] }) public items!: DataSourceResponseDto[];
}
