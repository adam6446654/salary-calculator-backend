import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AuthUserResponseDto {
  @ApiProperty({ format: 'uuid' }) public id!: string;
  @ApiProperty({ format: 'email' }) public email!: string;
  @ApiProperty({ enum: ['USER', 'ADMIN'] }) public role!: string;
  @ApiProperty() public emailVerified!: boolean;
  @ApiProperty() public tokenVersion!: number;
}

export class RegistrationResponseDto {
  @ApiProperty({ format: 'uuid' }) public id!: string;
  @ApiProperty({ format: 'email' }) public email!: string;
  @ApiProperty({ enum: [true] }) public verificationRequired!: true;
}

export class LoginResponseDto {
  @ApiProperty() public accessToken!: string;
  @ApiProperty({ type: AuthUserResponseDto }) public user!: AuthUserResponseDto;
}

export class RefreshResponseDto {
  @ApiProperty() public accessToken!: string;
}

export class MessageResponseDto {
  @ApiProperty() public message!: string;
}

export class HealthResponseDto {
  @ApiProperty({ enum: ['ok'] }) public status!: 'ok';
  @ApiProperty({ format: 'date-time' }) public timestamp!: string;
}

export class ReadinessResponseDto {
  @ApiProperty({ enum: ['ready'] }) public status!: 'ready';
  @ApiProperty({
    type: 'object',
    properties: {
      database: { type: 'string', enum: ['up'] },
      redis: { type: 'string', enum: ['up'] },
    },
  })
  public dependencies!: { database: 'up'; redis: 'up' };
}

export class CountryReferenceResponseDto {
  @ApiProperty({ example: 'US' }) public code!: string;
  @ApiProperty() public name!: string;
  @ApiProperty({ example: 'USD' }) public defaultCurrency!: string;
}

export class TaxYearReferenceResponseDto {
  @ApiProperty({ format: 'uuid' }) public id!: string;
  @ApiProperty() public year!: number;
  @ApiProperty({ format: 'date-time' }) public effectiveFrom!: string;
  @ApiPropertyOptional({ format: 'date-time', nullable: true }) public effectiveTo!: string | null;
  @ApiProperty({ example: 'USD' }) public currency!: string;
  @ApiProperty() public ruleVersion!: number;
  @ApiProperty({ type: 'object', additionalProperties: true }) public source!: object;
}

export class CurrencyRateResponseDto {
  @ApiProperty({ example: 'USD' }) public baseCurrency!: string;
  @ApiProperty({ example: 'EUR' }) public targetCurrency!: string;
  @ApiProperty({ example: '0.920000000000' }) public rate!: string;
  @ApiProperty() public source!: string;
  @ApiProperty({ format: 'date-time' }) public fetchedAt!: string;
  @ApiProperty() public stale!: boolean;
  @ApiProperty({ type: [String] }) public warnings!: string[];
}

export class SavedResourceResponseDto {
  @ApiProperty({ format: 'uuid' }) public id!: string;
  @ApiPropertyOptional({ nullable: true }) public label!: string | null;
  @ApiProperty({ type: 'object', additionalProperties: true }) public resultPayload!: object;
  @ApiPropertyOptional({ type: 'object', additionalProperties: true, nullable: true })
  public recalculatedResultPayload!: object | null;
  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  public displayResultPayload?: object;
  @ApiProperty({ format: 'date-time' }) public createdAt!: string;
  @ApiProperty({ format: 'date-time' }) public updatedAt!: string;
}

export class SavedResourceListResponseDto {
  @ApiProperty({ type: [SavedResourceResponseDto] }) public items!: SavedResourceResponseDto[];
  @ApiProperty() public total!: number;
  @ApiProperty() public page!: number;
  @ApiProperty() public pageSize!: number;
}

export class ShareLinkResponseDto {
  @ApiProperty({ format: 'uuid' }) public id!: string;
  @ApiPropertyOptional({ description: 'Returned only at creation/regeneration' })
  public slug?: string;
  @ApiProperty({ enum: ['CALCULATION', 'COMPARISON'] }) public resourceType!: string;
  @ApiPropertyOptional({ format: 'uuid' }) public resourceId?: string;
  @ApiPropertyOptional({ format: 'date-time', nullable: true }) public expiresAt!: string | null;
  @ApiProperty({ enum: ['ACTIVE', 'REVOKED', 'EXPIRED'] }) public status!: string;
}

export class SharedResultResponseDto {
  @ApiProperty({ enum: [true] }) public sharedCopy!: true;
  @ApiProperty({ enum: [true] }) public readOnly!: true;
  @ApiProperty({ enum: ['CALCULATION', 'COMPARISON'] }) public type!: string;
  @ApiPropertyOptional({ nullable: true }) public label!: string | null;
  @ApiProperty({ type: 'object', additionalProperties: true }) public result!: object;
  @ApiProperty({ format: 'date-time' }) public calculatedAt!: string;
  @ApiPropertyOptional({ format: 'date-time', nullable: true }) public expiresAt!: string | null;
  @ApiProperty({ type: [String] }) public notices!: string[];
}

export class ExportResponseDto {
  @ApiProperty({ format: 'uuid' }) public id!: string;
  @ApiProperty({ enum: ['CALCULATION', 'COMPARISON'] }) public resourceType!: string;
  @ApiPropertyOptional({ format: 'uuid', nullable: true }) public resourceId!: string | null;
  @ApiProperty({ enum: ['PDF', 'CSV'] }) public format!: string;
  @ApiProperty({ enum: ['QUEUED', 'PROCESSING', 'COMPLETE', 'FAILED', 'EXPIRED'] })
  public status!: string;
  @ApiPropertyOptional({ nullable: true }) public filename!: string | null;
  @ApiPropertyOptional({ nullable: true }) public contentType!: string | null;
  @ApiPropertyOptional({ nullable: true }) public sizeBytes!: number | null;
  @ApiPropertyOptional({ nullable: true }) public errorCode!: string | null;
  @ApiProperty() public attempts!: number;
  @ApiProperty({ format: 'date-time' }) public expiresAt!: string;
  @ApiPropertyOptional({ format: 'date-time', nullable: true }) public completedAt!: string | null;
  @ApiProperty({ format: 'date-time' }) public createdAt!: string;
  @ApiProperty({ format: 'date-time' }) public updatedAt!: string;
}

export class AdminOverviewResponseDto {
  @ApiProperty() public countries!: number;
  @ApiProperty() public taxYears!: number;
  @ApiProperty() public users!: number;
  @ApiProperty() public incompleteTaxDatasets!: number;
}

export class AdminRecordResponseDto {
  @ApiPropertyOptional({ description: 'Entity identifier' }) public id?: string;
  @ApiPropertyOptional({ description: 'Country code where applicable' }) public code?: string;
  @ApiPropertyOptional({ description: 'Human-readable entity name' }) public name?: string;
  @ApiPropertyOptional({ description: 'Lifecycle status where applicable' }) public status?: string;
  @ApiPropertyOptional({ type: 'object', additionalProperties: true }) public metadata?: object;
}

export class PaginatedAdminResponseDto {
  @ApiProperty({ type: [AdminRecordResponseDto] }) public items!: AdminRecordResponseDto[];
  @ApiProperty() public total!: number;
  @ApiProperty() public page!: number;
  @ApiProperty() public pageSize!: number;
}

export class CsvImportResponseDto {
  @ApiProperty() public valid!: boolean;
  @ApiProperty({ type: 'array', items: { type: 'object', additionalProperties: true } })
  public rows!: object[];
  @ApiProperty({ type: 'array', items: { type: 'object', additionalProperties: true } })
  public errors!: object[];
}

export class CsvImportAppliedResponseDto {
  @ApiProperty() public imported!: number;
  @ApiProperty({ format: 'uuid' }) public taxYearId!: string;
}
