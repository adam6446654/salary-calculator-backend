import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { FeatureFlagScope, UserRole } from '@prisma/client';

import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/auth/roles.decorator';
import { AuditService } from '../admin/audit.service';
import { isFeatureKey, type FeatureKey } from './feature-definitions';
import {
  FeatureFlagListResponseDto,
  FeatureFlagResponseDto,
  SetFeatureFlagOverrideDto,
  UpdateFeatureFlagDto,
} from './feature-flags.dto';
import { FeatureFlagsService } from './feature-flags.service';

@ApiTags('admin-platform')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller({ path: 'admin/platform/feature-flags', version: '1' })
export class AdminFeatureFlagsController {
  public constructor(
    private readonly service: FeatureFlagsService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @ApiOkResponse({ type: FeatureFlagListResponseDto })
  public list(): Promise<FeatureFlagListResponseDto> {
    return this.service.list();
  }

  @Patch(':key')
  @ApiOkResponse({ type: FeatureFlagResponseDto })
  public async update(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Param('key') rawKey: string,
    @Body() body: UpdateFeatureFlagDto,
  ): Promise<unknown> {
    const key = this.key(rawKey);
    const before = await this.service.resolve(key);
    const result = await this.service.setBase(key, body.enabled, user.id);
    await this.audit.record({
      actorId: user.id,
      action: 'feature_flag.updated',
      entityType: 'FeatureFlag',
      entityId: key,
      before,
      after: { enabled: body.enabled },
      correlationId,
    });
    return result;
  }

  @Put(':key/overrides')
  @ApiOkResponse({ type: FeatureFlagResponseDto })
  public async setOverride(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Param('key') rawKey: string,
    @Body() body: SetFeatureFlagOverrideDto,
  ): Promise<unknown> {
    const key = this.key(rawKey);
    const result = await this.service.setOverride(key, body, user.id);
    await this.audit.record({
      actorId: user.id,
      action: 'feature_flag.override_set',
      entityType: 'FeatureFlag',
      entityId: key,
      after: body,
      correlationId,
    });
    return result;
  }

  @Delete(':key/overrides/:scope/:scopeKey')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  public async removeOverride(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Param('key') rawKey: string,
    @Param('scope') rawScope: string,
    @Param('scopeKey') scopeKey: string,
  ): Promise<void> {
    const key = this.key(rawKey);
    if (!Object.values(FeatureFlagScope).includes(rawScope as FeatureFlagScope)) {
      throw new BadRequestException('Unknown feature flag scope');
    }
    const scope = rawScope as FeatureFlagScope;
    await this.service.removeOverride(key, scope, scopeKey);
    await this.audit.record({
      actorId: user.id,
      action: 'feature_flag.override_removed',
      entityType: 'FeatureFlag',
      entityId: key,
      before: { scope, scopeKey },
      correlationId,
    });
  }

  private key(value: string): FeatureKey {
    if (!isFeatureKey(value)) {
      throw new BadRequestException({ code: 'FEATURE_UNKNOWN', message: 'Unknown feature flag' });
    }
    return value;
  }
}
