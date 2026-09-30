import { Logger } from '@nestjs/common';
import { describeAiError } from './ai.errors';
import type {
  AiProvider,
  IdeaClassification,
  IdeaClassificationInput,
  RankingInsights,
  RankingInsightsInput,
} from './ai.types';

/**
 * Provider composto: tenta o primário (Claude) e, em QUALQUER falha
 * (timeout, rate limit, autenticação, recusa, saída inválida…), usa o
 * fallback (heurístico). O resultado informa o provider que o produziu.
 * O log contém apenas operação, provider e tipo/motivo do erro — nunca o
 * conteúdo da ideia ou das estatísticas.
 */
export class FallbackAiProvider implements AiProvider {
  private readonly logger = new Logger('AiProvider');

  constructor(
    private readonly primary: AiProvider,
    private readonly fallback: AiProvider,
  ) {}

  get name(): AiProvider['name'] {
    return this.primary.name;
  }

  async classifyIdea(
    input: IdeaClassificationInput,
  ): Promise<IdeaClassification> {
    try {
      return await this.primary.classifyIdea(input);
    } catch (error) {
      this.logFallback('classify_idea', error);
      return this.fallback.classifyIdea(input);
    }
  }

  async summarizeRankingInsights(
    input: RankingInsightsInput,
  ): Promise<RankingInsights> {
    try {
      return await this.primary.summarizeRankingInsights(input);
    } catch (error) {
      this.logFallback('ranking_insights', error);
      return this.fallback.summarizeRankingInsights(input);
    }
  }

  private logFallback(operation: string, error: unknown): void {
    this.logger.warn({
      event: 'ai.provider_fallback',
      operation,
      provider: this.primary.name,
      fallback: this.fallback.name,
      ...describeAiError(error),
    });
  }
}
