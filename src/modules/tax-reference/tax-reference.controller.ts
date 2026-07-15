import { Controller, Get, Param } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { TaxReferenceService } from './tax-reference.service';
import { Public } from '../../common/auth/public.decorator';
import {
  CountryReferenceResponseDto,
  TaxYearReferenceResponseDto,
} from '../../common/http/response.dto';

@ApiTags('tax-reference')
@Controller({ path: 'tax-reference', version: '1' })
export class TaxReferenceController {
  public constructor(private readonly service: TaxReferenceService) {}

  @Get('countries')
  @Public()
  @ApiOperation({ summary: 'List countries with published tax data' })
  @ApiOkResponse({ type: [CountryReferenceResponseDto] })
  public countries(): ReturnType<TaxReferenceService['countries']> {
    return this.service.countries();
  }

  @Get('countries/:code/tax-years')
  @Public()
  @ApiOperation({ summary: 'List published tax years and source metadata for a country' })
  @ApiOkResponse({ type: [TaxYearReferenceResponseDto] })
  public taxYears(@Param('code') code: string): ReturnType<TaxReferenceService['taxYears']> {
    return this.service.taxYears(code);
  }
}
