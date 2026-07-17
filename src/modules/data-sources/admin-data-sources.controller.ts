import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';

import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/auth/roles.decorator';
import { AuditService } from '../admin/audit.service';
import {
  AdminDataSourceListResponseDto,
  AdminDataSourceResponseDto,
  DataSourceKeyParamDto,
  UpsertDataSourceDto,
} from './data-sources.dto';
import { DataSourcesService } from './data-sources.service';

@ApiTags('admin-platform')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller({ path: 'admin/platform/data-sources', version: '1' })
export class AdminDataSourcesController {
  public constructor(
    private readonly service: DataSourcesService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @ApiOkResponse({ type: AdminDataSourceListResponseDto })
  public list(): Promise<{ items: unknown[] }> {
    return this.service.adminList();
  }

  @Put(':key')
  @ApiOkResponse({ type: AdminDataSourceResponseDto })
  public async upsert(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Param() params: DataSourceKeyParamDto,
    @Body() body: UpsertDataSourceDto,
  ): Promise<unknown> {
    const result = await this.service.upsert(params.key, body);
    await this.audit.record({
      actorId: user.id,
      action: 'data_source.upserted',
      entityType: 'DataSource',
      entityId: params.key,
      after: {
        kind: body.kind,
        authority: body.authority,
        active: body.active,
        geographies: body.geographies,
      },
      correlationId,
    });
    return result;
  }

  @Post(':key/checked')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: AdminDataSourceResponseDto })
  public async markChecked(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Param() params: DataSourceKeyParamDto,
  ): Promise<unknown> {
    const result = await this.service.markChecked(params.key);
    await this.audit.record({
      actorId: user.id,
      action: 'data_source.checked',
      entityType: 'DataSource',
      entityId: params.key,
      correlationId,
    });
    return result;
  }
}
