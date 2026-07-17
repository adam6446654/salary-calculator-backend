import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FeatureFlagScope } from '@prisma/client';
import { isUUID } from 'class-validator';

import { PrismaService } from '../../common/database/prisma.service';
import { FEATURE_DEFINITIONS, FEATURE_KEYS, type FeatureKey } from './feature-definitions';

export interface ResolvedFeatureFlag {
  key: FeatureKey;
  publicName: string;
  description: string;
  enabled: boolean;
  source: 'environment' | 'database' | 'global_override' | 'user_override';
}

@Injectable()
export class FeatureFlagsService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  public async list(userId?: string): Promise<{ items: ResolvedFeatureFlag[] }> {
    return { items: await Promise.all(FEATURE_KEYS.map((key) => this.resolve(key, userId))) };
  }

  public async resolve(key: FeatureKey, userId?: string): Promise<ResolvedFeatureFlag> {
    const definition = FEATURE_DEFINITIONS[key];
    const stored = await this.prisma.featureFlag.findUnique({
      where: { key },
      include: {
        overrides: {
          where: {
            OR: [
              { scope: FeatureFlagScope.GLOBAL, scopeKey: 'global' },
              ...(userId ? [{ scope: FeatureFlagScope.USER, scopeKey: userId }] : []),
            ],
            AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }],
          },
        },
      },
    });

    let enabled = this.environmentDefault(definition.environmentKey);
    let source: ResolvedFeatureFlag['source'] = 'environment';
    if (stored) {
      enabled = stored.enabled;
      source = 'database';
      const globalOverride = stored.overrides.find(
        (override) => override.scope === FeatureFlagScope.GLOBAL && override.scopeKey === 'global',
      );
      if (globalOverride) {
        enabled = globalOverride.enabled;
        source = 'global_override';
      }
      const userOverride = userId
        ? stored.overrides.find(
            (override) => override.scope === FeatureFlagScope.USER && override.scopeKey === userId,
          )
        : undefined;
      if (userOverride) {
        enabled = userOverride.enabled;
        source = 'user_override';
      }
    }

    return {
      key,
      publicName: definition.publicName,
      description: definition.description,
      enabled,
      source,
    };
  }

  public async assertEnabled(key: FeatureKey, userId?: string): Promise<void> {
    const flag = await this.resolve(key, userId);
    if (!flag.enabled) {
      throw new ForbiddenException({
        code: 'FEATURE_DISABLED',
        message: `${flag.publicName} is currently unavailable`,
      });
    }
  }

  public async setBase(
    key: FeatureKey,
    enabled: boolean,
    actorId: string,
  ): Promise<ResolvedFeatureFlag> {
    const definition = FEATURE_DEFINITIONS[key];
    await this.prisma.featureFlag.upsert({
      where: { key },
      create: {
        key,
        publicName: definition.publicName,
        description: definition.description,
        enabled,
        updatedById: actorId,
      },
      update: {
        enabled,
        publicName: definition.publicName,
        description: definition.description,
        updatedById: actorId,
      },
    });
    return this.resolve(key);
  }

  public async setOverride(
    key: FeatureKey,
    input: {
      scope: FeatureFlagScope;
      scopeKey?: string;
      enabled: boolean;
      expiresAt?: string;
    },
    actorId: string,
  ): Promise<ResolvedFeatureFlag> {
    if (input.scope === FeatureFlagScope.USER && !input.scopeKey) {
      throw new BadRequestException({
        code: 'FEATURE_OVERRIDE_SCOPE_INVALID',
        message: 'A user identifier is required for a user override',
      });
    }
    if (input.scope === FeatureFlagScope.USER && !isUUID(input.scopeKey)) {
      throw new BadRequestException({
        code: 'FEATURE_OVERRIDE_SCOPE_INVALID',
        message: 'A valid user identifier is required for a user override',
      });
    }
    const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
    if (expiresAt && expiresAt <= new Date()) {
      throw new BadRequestException({
        code: 'FEATURE_OVERRIDE_EXPIRY_INVALID',
        message: 'Feature override expiry must be in the future',
      });
    }
    const flag = await this.ensureFlag(key, actorId);
    const scopeKey = input.scope === FeatureFlagScope.GLOBAL ? 'global' : input.scopeKey!;
    await this.prisma.featureFlagOverride.upsert({
      where: {
        featureFlagId_scope_scopeKey: { featureFlagId: flag.id, scope: input.scope, scopeKey },
      },
      create: {
        featureFlagId: flag.id,
        scope: input.scope,
        scopeKey,
        enabled: input.enabled,
        expiresAt,
        overriddenById: actorId,
      },
      update: { enabled: input.enabled, expiresAt, overriddenById: actorId },
    });
    return this.resolve(key, input.scope === FeatureFlagScope.USER ? input.scopeKey : undefined);
  }

  public async removeOverride(
    key: FeatureKey,
    scope: FeatureFlagScope,
    scopeKey: string,
  ): Promise<void> {
    const flag = await this.prisma.featureFlag.findUnique({ where: { key } });
    if (!flag) throw new NotFoundException('Feature flag not found');
    await this.prisma.featureFlagOverride.delete({
      where: { featureFlagId_scope_scopeKey: { featureFlagId: flag.id, scope, scopeKey } },
    });
  }

  private async ensureFlag(key: FeatureKey, actorId: string): Promise<{ id: string }> {
    const definition = FEATURE_DEFINITIONS[key];
    return this.prisma.featureFlag.upsert({
      where: { key },
      create: {
        key,
        publicName: definition.publicName,
        description: definition.description,
        enabled: this.environmentDefault(definition.environmentKey),
        updatedById: actorId,
      },
      update: {},
      select: { id: true },
    });
  }

  private environmentDefault(environmentKey: string): boolean {
    const value = this.config.get<string | boolean>(environmentKey, false);
    return value === true || value === 'true' || value === '1';
  }
}
