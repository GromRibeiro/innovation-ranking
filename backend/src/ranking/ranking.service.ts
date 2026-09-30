import { Injectable } from '@nestjs/common';
import { Clock } from '../common/clock/clock';
import {
  assignRanks,
  findTiedUserIds,
  groupAvailablePeriods,
  orderStandings,
  resolveRankingPeriod,
} from './ranking.domain';
import { RankingRepository } from './ranking.repository';
import {
  DEFAULT_RANKING_LIMIT,
  type AvailablePeriods,
  type RankingQuery,
  type RankingResponse,
} from './ranking.types';

@Injectable()
export class RankingService {
  constructor(
    private readonly repository: RankingRepository,
    private readonly clock: Clock,
  ) {}

  /**
   * Ranking do período, lido do agregado mensal. O ledger só é consultado
   * quando há empate de pontos (critério "quem alcançou o total primeiro").
   */
  async getRanking(query: RankingQuery): Promise<RankingResponse> {
    const now = this.clock.now();
    const period = resolveRankingPeriod(query, now);
    const limit = query.limit ?? DEFAULT_RANKING_LIMIT;

    const { rows, totalParticipants } = await this.repository.findStandings(
      period,
      limit,
    );
    const tied = findTiedUserIds(rows);
    const reachedAt =
      tied.length > 0
        ? await this.repository.findReachedTotalAt(
            tied,
            period.start,
            period.end,
          )
        : new Map<number, Date>();

    const items = assignRanks(orderStandings(rows, reachedAt).slice(0, limit));
    return {
      period: period.type,
      year: period.year,
      month: period.month,
      range: {
        start: period.start.toISOString(),
        end: period.end.toISOString(),
      },
      generatedAt: now.toISOString(),
      limit,
      totalParticipants,
      items,
    };
  }

  async getAvailablePeriods(): Promise<AvailablePeriods> {
    const periods = await this.repository.findAvailablePeriods();
    return groupAvailablePeriods(periods, this.clock.now());
  }
}
