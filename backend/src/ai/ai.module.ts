import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createAiProvider } from './ai-provider.factory';
import { resolveAiConfig } from './ai.config';
import { AI_CONFIG, AI_PROVIDER } from './ai.tokens';
import type { AiProvider, ResolvedAiConfig } from './ai.types';
import { HeuristicProvider } from './heuristic.provider';

/**
 * Módulo de IA. Exporta:
 * - AI_PROVIDER: provider ativo (ver createAiProvider);
 * - HeuristicProvider: usado diretamente quando não faz sentido chamar o LLM
 *   (ex.: período sem dados);
 * - AI_CONFIG: configuração resolvida (limites de reprocessamento e cache).
 */
@Module({
  providers: [
    HeuristicProvider,
    {
      provide: AI_CONFIG,
      inject: [ConfigService],
      useFactory: (config: ConfigService): ResolvedAiConfig => {
        const logger = new Logger('AiModule');
        return resolveAiConfig(
          {
            apiKey: config.get<string>('AI_API_KEY'),
            model: config.get<string>('AI_MODEL'),
            timeoutMs: config.get<string>('AI_TIMEOUT_MS'),
            reprocessLimit: config.get<string>('AI_REPROCESS_LIMIT'),
            insightsCacheTtlMs: config.get<string>('AI_INSIGHTS_CACHE_TTL_MS'),
          },
          (message) => logger.warn({ event: 'ai.config', message }),
        );
      },
    },
    {
      provide: AI_PROVIDER,
      inject: [AI_CONFIG, HeuristicProvider],
      useFactory: (
        config: ResolvedAiConfig,
        heuristic: HeuristicProvider,
      ): AiProvider => {
        const logger = new Logger('AiModule');
        return createAiProvider(config, heuristic, (entry) =>
          logger.log(entry),
        );
      },
    },
  ],
  exports: [AI_PROVIDER, AI_CONFIG, HeuristicProvider],
})
export class AiModule {}
