import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Public } from '../../common/auth/public.decorator';
import { SharedResultResponseDto, ShareLinkResponseDto } from '../../common/http/response.dto';
import { CreateShareLinkDto, UpdateShareExpiryDto } from './sharing.dto';
import { SharingService } from './sharing.service';

@ApiTags('sharing')
@Controller({ version: '1' })
export class SharingController {
  public constructor(private readonly service: SharingService) {}

  @Post('share-links')
  @ApiBearerAuth()
  @ApiCreatedResponse({ type: ShareLinkResponseDto })
  public create(@CurrentUser() user: AuthUser, @Body() body: CreateShareLinkDto): Promise<unknown> {
    return this.service.create(user, body.resourceType, body.resourceId, body.expiresAt);
  }

  @Get('share-links')
  @ApiBearerAuth()
  @ApiOkResponse({ type: [ShareLinkResponseDto] })
  public list(@CurrentUser() user: AuthUser): Promise<unknown> {
    return this.service.list(user.id);
  }

  @Delete('share-links/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiNoContentResponse()
  public revoke(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.service.revoke(user.id, id);
  }

  @Post('share-links/:id/regenerate')
  @ApiBearerAuth()
  @ApiCreatedResponse({ type: ShareLinkResponseDto })
  public regenerate(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<unknown> {
    return this.service.regenerate(user, id);
  }

  @Patch('share-links/:id')
  @ApiBearerAuth()
  @ApiOkResponse({ type: ShareLinkResponseDto })
  public updateExpiry(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateShareExpiryDto,
  ): Promise<unknown> {
    return this.service.updateExpiry(user.id, id, body.expiresAt);
  }

  @Public()
  @Get('shared/:slug')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOkResponse({ type: SharedResultResponseDto })
  public shared(@Param('slug') slug: string): Promise<unknown> {
    return this.service.publicResult(slug);
  }
}
