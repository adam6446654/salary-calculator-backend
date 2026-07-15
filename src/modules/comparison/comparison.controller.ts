import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { ComparisonService } from './comparison.service';
import type { ComparisonResult } from './domain/comparison.types';
import { ComparisonInputDto } from './dto/comparison-input.dto';
import { ComparisonResultDto } from './dto/comparison-result.dto';
import { Public } from '../../common/auth/public.decorator';

@ApiTags('comparisons')
@Controller({ path: 'comparisons', version: '1' })
export class ComparisonController {
  public constructor(private readonly service: ComparisonService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Compare two offers with normalization, reasons, and break-even salary',
  })
  @ApiOkResponse({ type: ComparisonResultDto })
  public compare(@Body() input: ComparisonInputDto): Promise<ComparisonResult> {
    return this.service.compare(input);
  }
}
