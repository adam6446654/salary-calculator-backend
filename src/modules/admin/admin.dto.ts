import { Transform, Type } from 'class-transformer';
import {
  AccountStatus,
  DeductionKind,
  TaxableComponent,
  TaxDatasetStatus,
  UserRole,
} from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';

const DECIMAL = /^(?:0|[1-9]\d*)(?:\.\d{1,12})?$/;
const decimalString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'number' || typeof value === 'string' ? String(value) : value;

export class CountryDto {
  @ApiProperty({ minLength: 2, maxLength: 2, example: 'US' })
  @IsString()
  @Length(2, 2)
  public code!: string;
  @ApiProperty({ maxLength: 100 })
  @IsString()
  @MaxLength(100)
  public name!: string;
  @ApiProperty({ minLength: 3, maxLength: 3, example: 'USD' })
  @IsString()
  @Length(3, 3)
  public defaultCurrency!: string;
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  public active?: boolean;
}

export class TaxYearDto {
  @ApiProperty({ minLength: 2, maxLength: 2, example: 'US' })
  @IsString()
  @Length(2, 2)
  public countryCode!: string;
  @ApiProperty({ minimum: 1900, maximum: 2200 })
  @IsInt()
  @Min(1900)
  @Max(2200)
  public year!: number;
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  public ruleVersion?: number;
  @ApiProperty({ format: 'date' })
  @IsDateString()
  public effectiveFrom!: string;
  @ApiPropertyOptional({ format: 'date', nullable: true })
  @IsOptional()
  @IsDateString()
  public effectiveTo?: string;
  @ApiProperty({ minLength: 3, maxLength: 3, example: 'USD' })
  @IsString()
  @Length(3, 3)
  public currency!: string;
  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  public officialSourceName?: string;
  @ApiPropertyOptional({ format: 'uri', maxLength: 1000 })
  @IsOptional()
  @IsUrl({ require_tld: false })
  @MaxLength(1000)
  public officialSourceUrl?: string;
  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsDateString()
  public lastReviewedAt?: string;
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  public requireContiguousBrackets?: boolean;
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  public baseSalaryTaxable?: boolean;
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  public bonusTaxable?: boolean;
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  public commissionTaxable?: boolean;
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  public employerContributionTaxable?: boolean;
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  public benefitsTaxable?: boolean;
}

export class TaxBracketDto {
  @ApiProperty({ example: '0' })
  @Transform(decimalString)
  @Matches(DECIMAL)
  public lowerBound!: string;
  @ApiPropertyOptional({ example: '50000', nullable: true })
  @IsOptional()
  @Transform(decimalString)
  @Matches(DECIMAL)
  public upperBound?: string | null;
  @ApiProperty({ example: '20' })
  @Transform(decimalString)
  @Matches(DECIMAL)
  public ratePercent!: string;
  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  public sortOrder!: number;
}

export class DeductionRuleDto {
  @ApiProperty({ maxLength: 100 })
  @IsString()
  @MaxLength(100)
  public name!: string;
  @ApiProperty({ enum: DeductionKind })
  @IsEnum(DeductionKind)
  public kind!: DeductionKind;
  @ApiPropertyOptional({ example: '5' })
  @IsOptional()
  @Transform(decimalString)
  @Matches(DECIMAL)
  public ratePercent?: string;
  @ApiPropertyOptional({ example: '1000' })
  @IsOptional()
  @Transform(decimalString)
  @Matches(DECIMAL)
  public flatAmount?: string;
  @ApiPropertyOptional({ example: '5000' })
  @IsOptional()
  @Transform(decimalString)
  @Matches(DECIMAL)
  public capAmount?: string;
  @ApiProperty({ enum: TaxableComponent })
  @IsEnum(TaxableComponent)
  public taxableBasis!: TaxableComponent;
  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  public description?: string;
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  public active?: boolean;

  @ApiPropertyOptional({ minimum: 0, default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  public sortOrder?: number;
}

export class DatasetStatusDto {
  @ApiProperty({ enum: TaxDatasetStatus })
  @IsEnum(TaxDatasetStatus)
  public status!: TaxDatasetStatus;
}

export class ManageUserDto {
  @ApiPropertyOptional({ enum: AccountStatus })
  @IsOptional()
  @IsEnum(AccountStatus)
  public status?: AccountStatus;
  @ApiPropertyOptional({ enum: UserRole })
  @IsOptional()
  @IsEnum(UserRole)
  public role?: UserRole;
}

export class AdminUserListQueryDto {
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

  @ApiPropertyOptional({ type: String, enum: UserRole })
  @IsOptional()
  @IsEnum(UserRole)
  public role?: UserRole;

  @ApiPropertyOptional({ type: String, enum: AccountStatus })
  @IsOptional()
  @IsEnum(AccountStatus)
  public status?: AccountStatus;
}

export class AuditLogQueryDto {
  @ApiPropertyOptional({ type: Number, default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  public page = 1;

  @ApiPropertyOptional({ type: Number, default: 50, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  public pageSize = 50;

  @ApiPropertyOptional({ type: String, maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  public action?: string;

  @ApiPropertyOptional({ type: String, maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  public entityType?: string;

  @ApiPropertyOptional({ type: String, minLength: 2, maxLength: 2 })
  @IsOptional()
  @IsString()
  @Length(2, 2)
  public countryCode?: string;

  @ApiPropertyOptional({ type: Number, minimum: 1900, maximum: 2200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2200)
  public taxYear?: number;
}

export class UpdateCountryDto extends PartialType(OmitType(CountryDto, ['code'] as const)) {}
export class UpdateTaxYearDto extends PartialType(OmitType(TaxYearDto, ['countryCode'] as const)) {}
export class UpdateTaxBracketDto extends PartialType(TaxBracketDto) {}
export class UpdateDeductionRuleDto extends PartialType(DeductionRuleDto) {}
