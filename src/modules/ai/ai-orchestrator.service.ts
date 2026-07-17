import { createHash, createHmac } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiMode, AiRequestStatus, ConsentPurpose } from '@prisma/client';
import type { ZodType } from 'zod';

import { PrismaService } from '../../common/database/prisma.service';
import { ConsentService } from '../consent/consent.service';
import type { FeatureKey } from '../feature-flags/feature-definitions';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { AI_PROVIDER } from './ai.tokens';
import { AiProviderError, type AiProvider } from './domain/ai-provider';

export interface AiOrchestrationInput<T> {
  userId: string;
  feature: FeatureKey;
  purpose: ConsentPurpose;
  tool: string;
  capability: string;
  instructions: string;
  input: string;
  schemaName: string;
  outputSchema: ZodType<T>;
  promptVersionId?: string;
  mode?: AiMode;
  fallback: () => T | Promise<T>;
}

export interface AiOrchestrationResult<T> {
  data: T;
  requestedMode: AiMode;
  modeUsed: 'AI_ASSISTED' | 'DETERMINISTIC_ONLY';
  providerUsed: boolean;
  fallbackReason?: string;
}

@Injectable()
export class AiOrchestratorService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly features: FeatureFlagsService,
    private readonly consent: ConsentService,
    @Inject(AI_PROVIDER) private readonly provider: AiProvider,
  ) {}

  public async execute<T>(input: AiOrchestrationInput<T>): Promise<AiOrchestrationResult<T>> {
    const mode = input.mode ?? AiMode.AUTO;
    await this.features.assertEnabled(input.feature, input.userId);

    if (mode === AiMode.DETERMINISTIC_ONLY) {
      return this.fallback(input, mode, 'DETERMINISTIC_MODE');
    }

    const consentRecord = await this.consent.requireCurrent(input.userId, input.purpose);
    if (input.input.length > this.config.get<number>('OPENAI_MAX_INPUT_CHARS', 20_000)) {
      return this.fallback(input, mode, 'INPUT_LIMIT_EXCEEDED', consentRecord.id);
    }

    const providerConfiguration = await this.prisma.providerConfiguration.findUnique({
      where: { key: this.provider.name },
      select: { id: true, enabled: true, dailyRequestLimit: true },
    });
    if (providerConfiguration && !providerConfiguration.enabled) {
      return this.fallback(input, mode, 'PROVIDER_DISABLED', consentRecord.id);
    }
    if (!this.provider.isConfigured()) {
      return this.fallback(input, mode, 'PROVIDER_NOT_CONFIGURED', consentRecord.id);
    }
    const dailyLimit =
      providerConfiguration?.dailyRequestLimit ??
      this.config.get<number>('OPENAI_DAILY_REQUEST_LIMIT', 20);
    if (!(await this.withinDailyLimit(input.userId, dailyLimit))) {
      return this.fallback(input, mode, 'DAILY_LIMIT_EXCEEDED', consentRecord.id);
    }

    const model = this.config.getOrThrow<string>('OPENAI_MODEL');
    const startedAt = Date.now();
    const request = await this.prisma.aiRequest.create({
      data: {
        userId: input.userId,
        consentRecordId: consentRecord.id,
        promptVersionId: input.promptVersionId,
        providerConfigurationId: providerConfiguration?.id,
        tool: input.tool,
        capability: input.capability,
        purpose: input.purpose,
        mode,
        status: AiRequestStatus.PROCESSING,
        provider: this.provider.name,
        model,
        inputHash: this.hash(input.input),
      },
      select: { id: true },
    });

    try {
      const response = await this.provider.generateStructured({
        model,
        instructions: input.instructions,
        input: input.input,
        schemaName: input.schemaName,
        outputSchema: input.outputSchema,
        maxOutputTokens: this.config.get<number>('OPENAI_MAX_OUTPUT_TOKENS', 1200),
        safetyIdentifier: this.safetyIdentifier(input.userId),
      });
      await this.prisma.aiRequest.update({
        where: { id: request.id },
        data: {
          status: AiRequestStatus.COMPLETE,
          providerRequestId: response.providerRequestId,
          model: response.model,
          outputHash: this.hash(JSON.stringify(response.data)),
          inputTokens: response.inputTokens,
          outputTokens: response.outputTokens,
          latencyMs: Date.now() - startedAt,
          completedAt: new Date(),
        },
      });
      if (providerConfiguration) {
        await this.prisma.providerUsageEvent.create({
          data: {
            providerConfigurationId: providerConfiguration.id,
            userId: input.userId,
            capability: input.capability,
            providerRequestId: response.providerRequestId,
            inputUnits: response.inputTokens,
            outputUnits: response.outputTokens,
            outcome: 'COMPLETE',
          },
        });
      }
      return {
        data: response.data,
        requestedMode: mode,
        modeUsed: 'AI_ASSISTED',
        providerUsed: true,
      };
    } catch (error: unknown) {
      const code = error instanceof AiProviderError ? error.code : 'AI_PROVIDER_FAILED';
      await this.prisma.aiRequest.update({
        where: { id: request.id },
        data: {
          status: AiRequestStatus.FALLBACK,
          errorCode: code,
          fallbackUsed: true,
          latencyMs: Date.now() - startedAt,
          completedAt: new Date(),
        },
      });
      if (providerConfiguration) {
        await this.prisma.providerUsageEvent.create({
          data: {
            providerConfigurationId: providerConfiguration.id,
            userId: input.userId,
            capability: input.capability,
            outcome: code,
          },
        });
      }
      return this.fallback(input, mode, code, consentRecord.id, request.id);
    }
  }

  private async fallback<T>(
    input: AiOrchestrationInput<T>,
    mode: AiMode,
    reason: string,
    consentRecordId?: string,
    existingRequestId?: string,
  ): Promise<AiOrchestrationResult<T>> {
    const data = await input.fallback();
    if (!existingRequestId) {
      await this.prisma.aiRequest.create({
        data: {
          userId: input.userId,
          consentRecordId,
          promptVersionId: input.promptVersionId,
          tool: input.tool,
          capability: input.capability,
          purpose: input.purpose,
          mode,
          status: AiRequestStatus.FALLBACK,
          inputHash: this.hash(input.input),
          outputHash: this.hash(JSON.stringify(data)),
          errorCode: reason,
          fallbackUsed: true,
          completedAt: new Date(),
        },
      });
    }
    return {
      data,
      requestedMode: mode,
      modeUsed: 'DETERMINISTIC_ONLY',
      providerUsed: false,
      fallbackReason: reason,
    };
  }

  private async withinDailyLimit(userId: string, limit: number): Promise<boolean> {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const attempts = await this.prisma.aiRequest.count({
      where: {
        userId,
        provider: this.provider.name,
        createdAt: { gte: since },
        status: {
          in: [AiRequestStatus.PROCESSING, AiRequestStatus.COMPLETE, AiRequestStatus.FAILED],
        },
      },
    });
    return attempts < limit;
  }

  private hash(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }

  private safetyIdentifier(userId: string): string {
    const secret = this.config.getOrThrow<string>('JWT_ACCESS_SECRET');
    return createHmac('sha256', secret).update(userId).digest('hex');
  }
}
