import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { FeatureFlagListResponseDto } from './feature-flags.dto';
import { FeatureFlagsService } from './feature-flags.service';

@ApiTags('features')
@ApiBearerAuth()
@Controller({ path: 'features', version: '1' })
export class FeatureFlagsController {
  public constructor(private readonly service: FeatureFlagsService) {}

  @Get()
  @ApiOkResponse({ type: FeatureFlagListResponseDto })
  public list(@CurrentUser() user: AuthUser): Promise<FeatureFlagListResponseDto> {
    return this.service.list(user.id);
  }
}
