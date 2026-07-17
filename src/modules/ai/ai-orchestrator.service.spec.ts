import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiMode, ConsentPurpose } from '@prisma/client';
import { z } from 'zod';

import { AiOrchestratorService } from './ai-orchestrator.service';
import { AiProviderError } from './domain/ai-provider';

const OutputSchema = z.object({ explanation: z.string() });

const baseInput = {
  userId: 'user-1',
  feature: 'aiWritingEnabled' as const,
  purpose: ConsentPurpose.AI_ASSISTANCE,
  tool: 'test_explanation',
  capability: 'structured_text',
  instructions: 'Use only supplied facts.',
  input: 'private input that must not be stored',
  schemaName: 'test_explanation',
  outputSchema: OutputSchema,
  fallback: jest.fn().mockResolvedValue({ explanation: 'Deterministic explanation' }),
};

function setup() {
  const prisma = {
    providerConfiguration: { findUnique: jest.fn().mockResolvedValue(null) },
    providerUsageEvent: { create: jest.fn().mockResolvedValue({ id: 'usage-1' }) },
    aiRequest: {
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn().mockResolvedValue({ id: 'request-1' }),
      update: jest.fn().mockResolvedValue({ id: 'request-1' }),
    },
  };
  const config = new ConfigService({
    OPENAI_MODEL: 'configured-model',
    OPENAI_MAX_INPUT_CHARS: 20_000,
    OPENAI_MAX_OUTPUT_TOKENS: 1200,
    OPENAI_DAILY_REQUEST_LIMIT: 20,
    JWT_ACCESS_SECRET: 'test-secret-that-is-long-enough-for-a-stable-hmac',
  });
  const features = { assertEnabled: jest.fn().mockResolvedValue(undefined) };
  const consent = { requireCurrent: jest.fn().mockResolvedValue({ id: 'consent-1' }) };
  const provider = {
    name: 'openai',
    isConfigured: jest.fn().mockReturnValue(true),
    generateStructured: jest.fn().mockResolvedValue({
      data: { explanation: 'AI explanation' },
      providerRequestId: 'provider-request-1',
      model: 'configured-model',
      inputTokens: 20,
      outputTokens: 8,
    }),
  };
  const service = new AiOrchestratorService(
    prisma as never,
    config,
    features as never,
    consent as never,
    provider,
  );
  return { service, prisma, features, consent, provider };
}

describe('AiOrchestratorService', () => {
  it('defaults to AUTO and calls OpenAI when every gate passes', async () => {
    const { service, prisma, features, consent, provider } = setup();

    const result = await service.execute(baseInput);

    expect(result).toEqual({
      data: { explanation: 'AI explanation' },
      requestedMode: AiMode.AUTO,
      modeUsed: 'AI_ASSISTED',
      providerUsed: true,
    });
    expect(features.assertEnabled).toHaveBeenCalledWith('aiWritingEnabled', 'user-1');
    expect(consent.requireCurrent).toHaveBeenCalledWith('user-1', ConsentPurpose.AI_ASSISTANCE);
    expect(provider.generateStructured).toHaveBeenCalledTimes(1);
    expect(prisma.aiRequest.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ mode: AiMode.AUTO, inputHash: expect.any(String) }),
      select: { id: true },
    });
    expect(JSON.stringify(prisma.aiRequest.create.mock.calls)).not.toContain(baseInput.input);
  });

  it('honours DETERMINISTIC_ONLY without checking consent or calling a provider', async () => {
    const { service, consent, provider } = setup();

    const result = await service.execute({ ...baseInput, mode: AiMode.DETERMINISTIC_ONLY });

    expect(result).toEqual(
      expect.objectContaining({
        requestedMode: AiMode.DETERMINISTIC_ONLY,
        modeUsed: 'DETERMINISTIC_ONLY',
        providerUsed: false,
        fallbackReason: 'DETERMINISTIC_MODE',
      }),
    );
    expect(consent.requireCurrent).not.toHaveBeenCalled();
    expect(provider.generateStructured).not.toHaveBeenCalled();
  });

  it('cannot call a provider when current purpose specific consent is absent', async () => {
    const { service, consent, provider } = setup();
    consent.requireCurrent.mockRejectedValue(
      new ForbiddenException({ code: 'CONSENT_REQUIRED', message: 'Consent required' }),
    );

    await expect(service.execute(baseInput)).rejects.toBeInstanceOf(ForbiddenException);
    expect(provider.generateStructured).not.toHaveBeenCalled();
  });

  it('falls back safely when OpenAI is not configured', async () => {
    const { service, provider } = setup();
    provider.isConfigured.mockReturnValue(false);

    const result = await service.execute(baseInput);

    expect(result).toEqual(
      expect.objectContaining({
        data: { explanation: 'Deterministic explanation' },
        providerUsed: false,
        fallbackReason: 'PROVIDER_NOT_CONFIGURED',
      }),
    );
    expect(provider.generateStructured).not.toHaveBeenCalled();
  });

  it('does not call a provider that an administrator disabled', async () => {
    const { service, prisma, provider } = setup();
    prisma.providerConfiguration.findUnique.mockResolvedValue({
      id: 'provider-1',
      enabled: false,
      dailyRequestLimit: 10,
    });

    const result = await service.execute(baseInput);

    expect(result.fallbackReason).toBe('PROVIDER_DISABLED');
    expect(provider.generateStructured).not.toHaveBeenCalled();
  });

  it('records usage when an enabled managed provider completes work', async () => {
    const { service, prisma } = setup();
    prisma.providerConfiguration.findUnique.mockResolvedValue({
      id: 'provider-1',
      enabled: true,
      dailyRequestLimit: 10,
    });

    await service.execute(baseInput);

    expect(prisma.providerUsageEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        providerConfigurationId: 'provider-1',
        userId: 'user-1',
        capability: 'structured_text',
        outcome: 'COMPLETE',
      }),
    });
  });

  it('records a safe failure code and returns the deterministic result on provider failure', async () => {
    const { service, prisma, provider } = setup();
    provider.generateStructured.mockRejectedValue(new AiProviderError('OPENAI_RATE_LIMITED', true));

    const result = await service.execute(baseInput);

    expect(result.fallbackReason).toBe('OPENAI_RATE_LIMITED');
    expect(prisma.aiRequest.update).toHaveBeenCalledWith({
      where: { id: 'request-1' },
      data: expect.objectContaining({
        errorCode: 'OPENAI_RATE_LIMITED',
        fallbackUsed: true,
      }),
    });
    expect(prisma.aiRequest.create).toHaveBeenCalledTimes(1);
  });
});
