import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getRanking, type ApiError, type RankingParams, type RankingResponse } from '../services/api'
import { rankingKeys } from './queryKeys'

/**
 * Ranking do período. Ao trocar o filtro, mantém os dados anteriores
 * (`isPlaceholderData`) até a nova resposta chegar, evitando "piscar" a tela.
 */
export function useRanking(params: RankingParams) {
  return useQuery<RankingResponse, ApiError>({
    queryKey: rankingKeys.list(params),
    queryFn: ({ signal }) => getRanking(params, signal),
    placeholderData: keepPreviousData,
  })
}
