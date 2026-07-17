import { ConsentAction, ConsentPurpose } from '@prisma/client';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Equals,
  IsDateString,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ConsentNoticeResponseDto {
  @ApiProperty({ format: 'uuid' }) public id!: string;
  @ApiProperty({ enum: ConsentPurpose }) public purpose!: ConsentPurpose;
  @ApiProperty() public version!: string;
  @ApiProperty() public notice!: string;
  @ApiProperty({ format: 'date-time' }) public effectiveAt!: string;
  @ApiProperty() public granted!: boolean;
  @ApiPropertyOptional({ format: 'date-time', nullable: true }) public grantedAt!: string | null;
}

export class ConsentNoticeListResponseDto {
  @ApiProperty({ type: [ConsentNoticeResponseDto] }) public items!: ConsentNoticeResponseDto[];
}

export class GrantConsentDto {
  @ApiProperty({ enum: ConsentPurpose })
  @IsEnum(ConsentPurpose)
  public purpose!: ConsentPurpose;

  @ApiProperty({ maxLength: 50 })
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  public version!: string;

  @ApiProperty({ enum: [true] })
  @Equals(true)
  public accepted!: true;

  @ApiPropertyOptional({ enum: ['web', 'mobile', 'api'], default: 'web' })
  @IsOptional()
  @IsIn(['web', 'mobile', 'api'])
  public source: 'web' | 'mobile' | 'api' = 'web';
}

export class ConsentRecordResponseDto {
  @ApiProperty({ format: 'uuid' }) public id!: string;
  @ApiProperty({ enum: ConsentPurpose }) public purpose!: ConsentPurpose;
  @ApiProperty() public version!: string;
  @ApiProperty({ enum: ConsentAction }) public action!: ConsentAction;
  @ApiProperty({ format: 'date-time' }) public recordedAt!: string;
}

export class ConsentRecordListResponseDto {
  @ApiProperty({ type: [ConsentRecordResponseDto] }) public items!: ConsentRecordResponseDto[];
}

export class CreateConsentVersionDto {
  @ApiProperty({ enum: ConsentPurpose })
  @IsEnum(ConsentPurpose)
  public purpose!: ConsentPurpose;

  @ApiProperty({ maxLength: 50 })
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  public version!: string;

  @ApiProperty({ maxLength: 10000 })
  @IsString()
  @MinLength(20)
  @MaxLength(10000)
  public notice!: string;

  @ApiProperty({ format: 'date-time' })
  @IsDateString()
  public effectiveAt!: string;
}

export class ConsentVersionResponseDto {
  @ApiProperty({ format: 'uuid' }) public id!: string;
  @ApiProperty({ enum: ConsentPurpose }) public purpose!: ConsentPurpose;
  @ApiProperty() public version!: string;
  @ApiProperty() public notice!: string;
  @ApiProperty() public active!: boolean;
  @ApiProperty({ format: 'date-time' }) public effectiveAt!: string;
  @ApiPropertyOptional({ format: 'date-time', nullable: true }) public retiredAt!: string | null;
  @ApiProperty({ format: 'date-time' }) public createdAt!: string;
}

export class ConsentVersionListResponseDto {
  @ApiProperty({ type: [ConsentVersionResponseDto] }) public items!: ConsentVersionResponseDto[];
}
