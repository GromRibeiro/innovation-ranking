import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { filterToRankingParams, type RankingFilter } from '../lib/period'
import type { ApiError } from '../services/api'
import { getRankingInsights, type RankingInsightsResponse } from '../services/insightsApi'
import { rankingKeys } from './queryKeys'

/** O backend guarda o resumo em cache por até 10 min; refazer antes disso devolveria o mesmo conteúdo. */
export const INSIGHTS_STALE_TIME_MS = 10 * 60 * 1000

/**
 * Resumo do período (IA ou heurístico) para o mesmo filtro do ranking.
 * Query independente do ranking: uma falha aqui não afeta a classificação.
 */
export function useRankingInsights(filter: RankingFilter) {
  const { period, year, month } = filterToRankingParams(filter)
  const params = { period, year, month }
  return useQuery<RankingInsightsResponse, ApiError>({
    queryKey: rankingKeys.insights(params),
    queryFn: ({ signal }) => getRankingInsights(params, signal),
    staleTime: INSIGHTS_STALE_TIME_MS,
    refetchOnWindowFocus: false,
    placeholderData: keepPreviousData,
  })
}
