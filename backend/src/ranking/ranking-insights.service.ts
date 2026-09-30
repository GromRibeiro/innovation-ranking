import { Inject, Injectable, Logger } from '@nestjs/common';
import { describeAiError } from '../ai/ai.errors';
import { AI_CONFIG, AI_PROVIDER } from '../ai/ai.tokens';
import type {
  AiProvider,
  RankingInsights,
  RankingInsightsInput,
  ResolvedAiConfig,
} from '../ai/ai.types';
import { HeuristicProvider, hasActivity } from '../ai/heuristic.provider';
import { TtlCache } from '../common/cache/ttl-cache';
import { Clock } from '../common/clock/clock';
import { buildInsightsInput, previousPeriodOf } from './ranking-insights.domain';
import { RankingInsightsRepository } from './ranking-insights.repository';
import { resolveRankingPeriod } from './ranking.domain';
import { RankingService } from './ranking.service';
import {
  INSIGHTS_TOP_N,
  type RankingInsightsResponse,
  type RankingPeriod,
  type RankingPeriodQuery,
} from './ranking.types';

/**
 * Insights do ranking gerados por IA a partir de números AGREGADOS e
 * PSEUDONIMIZADOS do período:
 * - período sem atividade → texto padrão, sem chamar o LLM;
 * - cache em memória por período (TTL AI_INSIGHTS_CACHE_TTL_MS, padrão 10 min);
 * - falha/timeout do LLM → heurístico (nunca 500 por causa da IA).
 */
@Injectable()
export class RankingInsightsService {
  private readonly logger = new Logger(RankingInsightsService.name);
  private readonly cache: TtlCache<RankingInsightsResponse>;

  constructor(
    private readonly repository: RankingInsightsRepository,
    private readonly ranking: RankingService,
    @Inject(AI_PROVIDER) private readonly provider: AiProvider,
    private readonly heuristic: HeuristicProvider,
    @Inject(AI_CONFIG) config: ResolvedAiConfig,
    private readonly clock: Clock,
  ) {
    this.cache = new TtlCache(config.insightsCacheTtlMs, () =>
      this.clock.now().getTime(),
    );
  }

  /** @throws InvalidRequestError (400) quando a combinação de filtros é ambígua. */
  getInsights(query: RankingPeriodQuery): Promise<RankingInsightsResponse> {
    const period = resolveRankingPeriod(query, this.clock.now());
    const key = `${period.type}:${period.year}:${period.month ?? 'all'}`;
    return this.cache.getOrCreate(key, () => this.generate(period));
  }

  private async generate(
    period: RankingPeriod,
  ): Promise<RankingInsightsResponse> {
    const startedAt = this.clock.now();
    const previous = previousPeriodOf(period);
    const [top, totals, eventTypes, ideas, departments, previousTotals] =
      await Promise.all([
        this.ranking.getRanking({
          period: period.type,
          year: period.year,
          month: period.month ?? undefined,
          limit: INSIGHTS_TOP_N,
        }),
        this.repository.findPeriodTotals(period),
        this.repository.findPointsByEventType(period),
        this.repository.findIdeaBreakdown(period),
        this.repository.findDepartmentTotals(period),
        this.repository.findPeriodTotals(previous),
      ]);

    const stats = buildInsightsInput({
      period,
      totals,
      eventTypes,
      ideas,
      departments,
      top: top.items,
      previousPeriod: previous,
      previousTotals,
    });
    const insights = await this.summarize(stats);

    this.logger.log({
      event: 'ranking.insights_generated',
      period: period.type,
      year: period.year,
      month: period.month,
      provider: insights.provider,
      durationMs: this.clock.now().getTime() - startedAt.getTime(),
    });
    return {
      period: period.type,
      year: period.year,
      month: period.month,
      range: {
        start: period.start.toISOString(),
        end: period.end.toISOString(),
      },
      generatedAt: startedAt.toISOString(),
      provider: insights.provider,
      insights: { headline: insights.headline, highlights: insights.highlights },
      stats,
    };
  }

  private async summarize(
    stats: RankingInsightsInput,
  ): Promise<RankingInsights> {
    if (!hasActivity(stats)) {
      return this.heuristic.summarizeRankingInsights(stats);
    }
    try {
      return await this.provider.summarizeRankingInsights(stats);
    } catch (error) {
      // O provider composto já faz fallback; isto cobre um provider que lance.
      this.logger.warn({
        event: 'ranking.insights_fallback',
        provider: this.provider.name,
        ...describeAiError(error),
      });
      return this.heuristic.summarizeRankingInsights(stats);
    }
  }
}
