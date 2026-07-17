import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';

import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/auth/roles.decorator';
import { AuditService } from '../admin/audit.service';
import {
  ConsentVersionListResponseDto,
  ConsentVersionResponseDto,
  CreateConsentVersionDto,
} from './consent.dto';
import { ConsentService } from './consent.service';

@ApiTags('admin-platform')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller({ path: 'admin/platform/consent-versions', version: '1' })
export class AdminConsentController {
  public constructor(
    private readonly service: ConsentService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @ApiOkResponse({ type: ConsentVersionListResponseDto })
  public list(): Promise<{ items: unknown[] }> {
    return this.service.listVersions();
  }

  @Post()
  @ApiCreatedResponse({ type: ConsentVersionResponseDto })
  public async create(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Body() body: CreateConsentVersionDto,
  ): Promise<unknown> {
    const result = await this.service.createVersion({
      ...body,
      effectiveAt: new Date(body.effectiveAt),
    });
    await this.audit.record({
      actorId: user.id,
      action: 'consent_version.created',
      entityType: 'ConsentVersion',
      after: { purpose: body.purpose, version: body.version, effectiveAt: body.effectiveAt },
      correlationId,
    });
    return result;
  }

  @Post(':id/activate')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: ConsentVersionResponseDto })
  public async activate(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<unknown> {
    const result = await this.service.activateVersion(id);
    await this.audit.record({
      actorId: user.id,
      action: 'consent_version.activated',
      entityType: 'ConsentVersion',
      entityId: id,
      correlationId,
    });
    return result;
  }
}
