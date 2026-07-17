import { Module } from '@nestjs/common';

import { ConsentModule } from '../consent/consent.module';
import { FeatureFlagsModule } from '../feature-flags/feature-flags.module';
import { AiOrchestratorService } from './ai-orchestrator.service';
import { OpenAiProvider } from './openai.provider';
import { AI_PROVIDER } from './ai.tokens';

@Module({
  imports: [FeatureFlagsModule, ConsentModule],
  providers: [
    OpenAiProvider,
    { provide: AI_PROVIDER, useExisting: OpenAiProvider },
    AiOrchestratorService,
  ],
  exports: [AI_PROVIDER, AiOrchestratorService],
})
export class AiModule {}
