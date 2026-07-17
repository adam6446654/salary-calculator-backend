import type { ZodType } from 'zod';

export interface StructuredAiRequest<T> {
  model: string;
  instructions: string;
  input: string;
  schemaName: string;
  outputSchema: ZodType<T>;
  maxOutputTokens: number;
  safetyIdentifier: string;
}

export interface StructuredAiResponse<T> {
  data: T;
  providerRequestId: string;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
}

export interface AiProvider {
  readonly name: string;
  isConfigured(): boolean;
  generateStructured<T>(request: StructuredAiRequest<T>): Promise<StructuredAiResponse<T>>;
}

export class AiProviderError extends Error {
  public constructor(
    public readonly code: string,
    public readonly retryable: boolean,
  ) {
    super(code);
    this.name = 'AiProviderError';
  }
}
