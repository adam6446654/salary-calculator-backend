import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { Public } from '../../common/auth/public.decorator';
import { DataSourceListResponseDto } from './data-sources.dto';
import { DataSourcesService } from './data-sources.service';

@ApiTags('data-sources')
@Controller({ path: 'data-sources', version: '1' })
export class DataSourcesController {
  public constructor(private readonly service: DataSourcesService) {}

  @Public()
  @Get()
  @ApiOkResponse({ type: DataSourceListResponseDto })
  public list(): Promise<{ items: unknown[] }> {
    return this.service.publicList();
  }
}
