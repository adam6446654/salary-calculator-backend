import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { CalculationService } from './calculation.service';
import type { CalculationResult } from './domain/calculation.types';
import { OfferInputDto } from './dto/offer-input.dto';
import { CalculationResultDto } from './dto/calculation-result.dto';
import { Public } from '../../common/auth/public.decorator';

@ApiTags('calculations')
@Controller({ path: 'calculations', version: '1' })
export class CalculationController {
  public constructor(private readonly service: CalculationService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Calculate the complete financial and time value of one offer' })
  @ApiOkResponse({ type: CalculationResultDto })
  public calculate(@Body() input: OfferInputDto): Promise<CalculationResult> {
    return this.service.calculate(input);
  }
}
