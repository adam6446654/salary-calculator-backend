import { IsDateString, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { SavedResourceType } from '@prisma/client';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateShareLinkDto {
  @ApiProperty({ enum: SavedResourceType })
  @IsEnum(SavedResourceType)
  public resourceType!: SavedResourceType;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  public resourceId!: string;

  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  @IsOptional()
  @IsDateString()
  public expiresAt?: string;
}

export class UpdateShareExpiryDto {
  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  @IsOptional()
  @IsDateString()
  public expiresAt?: string | null;
}
