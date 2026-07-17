import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { FeatureFlagScope } from '@prisma/client';

export class FeatureFlagResponseDto {
  @ApiProperty() public key!: string;
  @ApiProperty() public publicName!: string;
  @ApiProperty() public description!: string;
  @ApiProperty() public enabled!: boolean;
  @ApiProperty({ enum: ['environment', 'database', 'global_override', 'user_override'] })
  public source!: string;
}

export class FeatureFlagListResponseDto {
  @ApiProperty({ type: [FeatureFlagResponseDto] }) public items!: FeatureFlagResponseDto[];
}

export class UpdateFeatureFlagDto {
  @ApiProperty() @IsBoolean() public enabled!: boolean;

  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  @IsOptional()
  @IsDateString()
  public expiresAt?: string;
}

export class SetFeatureFlagOverrideDto {
  @ApiProperty({ enum: FeatureFlagScope })
  @IsEnum(FeatureFlagScope)
  public scope!: FeatureFlagScope;

  @ApiPropertyOptional({ description: 'User UUID for a USER override' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  public scopeKey?: string;

  @ApiProperty() @IsBoolean() public enabled!: boolean;
}
