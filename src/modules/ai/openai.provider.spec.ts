import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { z } from 'zod';

import { AiProviderError } from './domain/ai-provider';
import { OpenAiProvider } from './openai.provider';

const mockParse = jest.fn();

jest.mock('openai', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({ responses: { parse: mockParse } })),
}));

const OutputSchema = z.object({ explanation: z.string() });
const request = {
  model: 'configured-model',
  instructions: 'Explain only the supplied facts.',
  input: 'A bounded user supplied value',
  schemaName: 'explanation',
  outputSchema: OutputSchema,
  maxOutputTokens: 300,
  safetyIdentifier: 'one-way-user-identifier',
};

describe('OpenAiProvider', () => {
  beforeEach(() => jest.clearAllMocks());

  it('uses Responses structured output without provider storage', async () => {
    mockParse.mockResolvedValue({
      id: 'response-1',
      _request_id: 'request-1',
      model: 'configured-model',
      output_parsed: { explanation: 'Grounded explanation' },
      usage: { input_tokens: 12, output_tokens: 4 },
    });
    const provider = configuredProvider();

    await expect(provider.generateStructured(request)).resolves.toEqual({
      data: { explanation: 'Grounded explanation' },
      providerRequestId: 'request-1',
      model: 'configured-model',
      inputTokens: 12,
      outputTokens: 4,
    });
    expect(mockParse).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'configured-model',
        instructions: request.instructions,
        input: request.input,
        max_output_tokens: 300,
        safety_identifier: request.safetyIdentifier,
        store: false,
        text: { format: expect.any(Object) },
      }),
    );
  });

  it('does not construct a client when OpenAI is disabled', () => {
    const provider = new OpenAiProvider(
      new ConfigService({ OPENAI_ENABLED: false, OPENAI_API_KEY: 'unused-key' }),
    );

    expect(provider.isConfigured()).toBe(false);
    expect(OpenAI).not.toHaveBeenCalled();
  });

  it('returns a safe retryable code instead of leaking provider errors', async () => {
    mockParse.mockRejectedValue(
      Object.assign(new Error('sensitive provider text'), { status: 429 }),
    );
    const provider = configuredProvider();

    await expect(provider.generateStructured(request)).rejects.toEqual(
      new AiProviderError('OPENAI_RATE_LIMITED', true),
    );
  });
});

function configuredProvider(): OpenAiProvider {
  return new OpenAiProvider(
    new ConfigService({
      OPENAI_ENABLED: true,
      OPENAI_API_KEY: 'test-key-that-is-never-sent-anywhere',
      OPENAI_MODEL: 'configured-model',
      OPENAI_TIMEOUT_MS: 5000,
    }),
  );
}
