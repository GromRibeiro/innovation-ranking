import { Controller, Get, Query } from '@nestjs/common';
import {
  RankingPeriodQueryDto,
  RankingQueryDto,
} from './dto/ranking-query.dto';
import { RankingInsightsService } from './ranking-insights.service';
import { RankingService } from './ranking.service';
import type {
  AvailablePeriods,
  RankingInsightsResponse,
  RankingResponse,
} from './ranking.types';

/** Leitura pública (sem autenticação): o ranking não expõe e-mail nem dados sensíveis. */
@Controller('ranking')
export class RankingController {
  constructor(
    private readonly rankingService: RankingService,
    private readonly insightsService: RankingInsightsService,
  ) {}

  @Get()
  getRanking(@Query() query: RankingQueryDto): Promise<RankingResponse> {
    return this.rankingService.getRanking({
      period: query.period,
      year: query.year,
      month: query.month,
      limit: query.limit,
    });
  }

  /** Períodos com dados no agregado (filtro "Meses anteriores"). */
  @Get('periods')
  getPeriods(): Promise<AvailablePeriods> {
    return this.rankingService.getAvailablePeriods();
  }

  /**
   * Insights do período (IA sobre números agregados e pseudonimizados; sem
   * AI_API_KEY, heurístico). Mesmos filtros de período do ranking.
   */
  @Get('insights')
  getInsights(
    @Query() query: RankingPeriodQueryDto,
  ): Promise<RankingInsightsResponse> {
    return this.insightsService.getInsights({
      period: query.period,
      year: query.year,
      month: query.month,
    });
  }
}
