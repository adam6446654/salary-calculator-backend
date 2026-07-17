import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ConsentPurpose } from '@prisma/client';

import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import {
  ConsentNoticeListResponseDto,
  ConsentRecordListResponseDto,
  ConsentRecordResponseDto,
  GrantConsentDto,
} from './consent.dto';
import { ConsentService } from './consent.service';

@ApiTags('consent')
@ApiBearerAuth()
@Controller({ path: 'consent', version: '1' })
export class ConsentController {
  public constructor(private readonly service: ConsentService) {}

  @Get('notices')
  @ApiOkResponse({ type: ConsentNoticeListResponseDto })
  public notices(@CurrentUser() user: AuthUser): Promise<{ items: unknown[] }> {
    return this.service.notices(user.id);
  }

  @Get('history')
  @ApiOkResponse({ type: ConsentRecordListResponseDto })
  public history(@CurrentUser() user: AuthUser): Promise<{ items: unknown[] }> {
    return this.service.history(user.id);
  }

  @Post()
  @ApiCreatedResponse({ type: ConsentRecordResponseDto })
  public grant(@CurrentUser() user: AuthUser, @Body() body: GrantConsentDto): Promise<unknown> {
    return this.service.grant(user.id, body);
  }

  @Delete(':purpose')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  public withdraw(
    @CurrentUser() user: AuthUser,
    @Param('purpose', new ParseEnumPipe(ConsentPurpose)) purpose: ConsentPurpose,
  ): Promise<void> {
    return this.service.withdraw(user.id, purpose);
  }
}
