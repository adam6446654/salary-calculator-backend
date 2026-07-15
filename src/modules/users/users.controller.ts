import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { AuthUserResponseDto } from '../../common/http/response.dto';

@ApiTags('users')
@ApiBearerAuth()
@Controller({ path: 'users/me', version: '1' })
export class UsersController {
  @Get()
  @ApiOkResponse({ type: AuthUserResponseDto })
  public me(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }
}
