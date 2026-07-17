import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';

import {
  AiProviderError,
  type AiProvider,
  type StructuredAiRequest,
  type StructuredAiResponse,
} from './domain/ai-provider';

@Injectable()
export class OpenAiProvider implements AiProvider {
  public readonly name = 'openai';
  private readonly client: OpenAI | null;

  public constructor(private readonly config: ConfigService) {
    const apiKey = config.get<string>('OPENAI_API_KEY');
    this.client =
      this.enabled() && apiKey
        ? new OpenAI({
            apiKey,
            timeout: config.get<number>('OPENAI_TIMEOUT_MS', 20_000),
            maxRetries: 0,
          })
        : null;
  }

  public isConfigured(): boolean {
    return this.client !== null && Boolean(this.config.get<string>('OPENAI_MODEL'));
  }

  public async generateStructured<T>(
    request: StructuredAiRequest<T>,
  ): Promise<StructuredAiResponse<T>> {
    if (!this.client) throw new AiProviderError('OPENAI_NOT_CONFIGURED', false);
    try {
      const response = await this.client.responses.parse({
        model: request.model,
        instructions: request.instructions,
        input: request.input,
        text: { format: zodTextFormat(request.outputSchema, request.schemaName) },
        max_output_tokens: request.maxOutputTokens,
        safety_identifier: request.safetyIdentifier,
        store: false,
      });
      if (response.output_parsed === null) {
        throw new AiProviderError('OPENAI_OUTPUT_SCHEMA_INVALID', false);
      }
      return {
        data: response.output_parsed,
        providerRequestId: response._request_id ?? response.id,
        model: response.model,
        inputTokens: response.usage?.input_tokens ?? null,
        outputTokens: response.usage?.output_tokens ?? null,
      };
    } catch (error: unknown) {
      if (error instanceof AiProviderError) throw error;
      throw this.safeError(error);
    }
  }

  private enabled(): boolean {
    const value = this.config.get<string | boolean>('OPENAI_ENABLED', false);
    return value === true || value === 'true' || value === '1';
  }

  private safeError(error: unknown): AiProviderError {
    const status =
      typeof error === 'object' && error !== null && 'status' in error
        ? Number(error.status)
        : undefined;
    if (status === 401 || status === 403)
      return new AiProviderError('OPENAI_AUTHENTICATION_FAILED', false);
    if (status === 429) return new AiProviderError('OPENAI_RATE_LIMITED', true);
    if (status === 400 || status === 422)
      return new AiProviderError('OPENAI_REQUEST_REJECTED', false);
    if (status !== undefined && status >= 500)
      return new AiProviderError('OPENAI_UNAVAILABLE', true);
    return new AiProviderError('OPENAI_CONNECTION_FAILED', true);
  }
}
