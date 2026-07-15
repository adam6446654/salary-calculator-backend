import { ExportFormat, SavedResourceType } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateExportDto {
  @ApiProperty({ enum: SavedResourceType })
  @IsEnum(SavedResourceType)
  public resourceType!: SavedResourceType;
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  public resourceId!: string;
  @ApiProperty({ enum: ExportFormat })
  @IsEnum(ExportFormat)
  public format!: ExportFormat;
  @ApiPropertyOptional({ maxLength: 150 })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  public filename?: string;
}
