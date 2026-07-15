import { Controller, Get, Param } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { Public } from '../../common/auth/public.decorator';
import { exchangeRate } from '../../common/financial/decimal';
import { CurrencyRateResponseDto } from '../../common/http/response.dto';
import { CurrencyService } from './currency.service';

@ApiTags('currency')
@Controller({ path: 'currency', version: '1' })
export class CurrencyController {
  public constructor(private readonly service: CurrencyService) {}

  @Public()
  @Get('rates/:base/:target')
  @ApiOkResponse({ type: CurrencyRateResponseDto })
  public async rate(
    @Param('base') base: string,
    @Param('target') target: string,
  ): Promise<unknown> {
    const result = await this.service.convert(1, base, target);
    return {
      baseCurrency: result.baseCurrency,
      targetCurrency: result.targetCurrency,
      rate: exchangeRate(result.rate),
      source: result.source,
      fetchedAt: result.fetchedAt,
      stale: result.stale,
      warnings: result.warnings,
    };
  }
}
