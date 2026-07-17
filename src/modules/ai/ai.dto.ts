import { ApiPropertyOptional } from '@nestjs/swagger';
import { AiMode } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';

export class AiModeDto {
  @ApiPropertyOptional({
    enum: AiMode,
    default: AiMode.AUTO,
    description: 'AUTO is the production default and uses AI when all platform gates pass',
  })
  @IsOptional()
  @IsEnum(AiMode)
  public mode: AiMode = AiMode.AUTO;
}
