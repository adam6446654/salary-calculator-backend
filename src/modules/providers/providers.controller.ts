import { Body, Controller, Get, Headers, Param, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';

import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/auth/roles.decorator';
import { AuditService } from '../admin/audit.service';
import {
  ProviderConfigurationListResponseDto,
  ProviderConfigurationResponseDto,
  ProviderHealthListResponseDto,
  ProviderKeyParamDto,
  ProviderUsageQueryDto,
  ProviderUsageResponseDto,
  UpsertProviderConfigurationDto,
} from './providers.dto';
import { ProvidersService } from './providers.service';

@ApiTags('admin-platform')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller({ path: 'admin/platform/providers', version: '1' })
export class ProvidersController {
  public constructor(
    private readonly service: ProvidersService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @ApiOkResponse({ type: ProviderConfigurationListResponseDto })
  public list(): Promise<{ items: unknown[] }> {
    return this.service.list();
  }

  @Get(':key')
  @ApiOkResponse({ type: ProviderConfigurationResponseDto })
  public get(@Param() params: ProviderKeyParamDto): Promise<unknown> {
    return this.service.get(params.key);
  }

  @Get(':key/health')
  @ApiOkResponse({ type: ProviderHealthListResponseDto })
  public health(@Param() params: ProviderKeyParamDto): Promise<{ items: unknown[] }> {
    return this.service.health(params.key);
  }

  @Get(':key/usage')
  @ApiOkResponse({ type: ProviderUsageResponseDto })
  public usage(
    @Param() params: ProviderKeyParamDto,
    @Query() query: ProviderUsageQueryDto,
  ): ReturnType<ProvidersService['usage']> {
    return this.service.usage(params.key, query.days);
  }

  @Put(':key')
  @ApiOkResponse({ type: ProviderConfigurationResponseDto })
  public async upsert(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Param() params: ProviderKeyParamDto,
    @Body() body: UpsertProviderConfigurationDto,
  ): Promise<unknown> {
    const result = await this.service.upsert(params.key, body, user.id);
    await this.audit.record({
      actorId: user.id,
      action: 'provider_configuration.upserted',
      entityType: 'ProviderConfiguration',
      entityId: params.key,
      after: {
        kind: body.kind,
        displayName: body.displayName,
        enabled: body.enabled,
        capabilities: body.capabilities,
        timeoutMs: body.timeoutMs,
        dailyRequestLimit: body.dailyRequestLimit,
      },
      correlationId,
    });
    return result;
  }
}
