import { useQuery } from '@tanstack/react-query'
import { getRankingPeriods, type ApiError, type RankingPeriods } from '../services/api'
import { rankingKeys } from './queryKeys'

/** Anos/meses com dados (filtro "Meses anteriores" e "Anual"). */
export function useRankingPeriods() {
  return useQuery<RankingPeriods, ApiError>({
    queryKey: rankingKeys.periods(),
    queryFn: ({ signal }) => getRankingPeriods(signal),
    staleTime: 5 * 60_000,
  })
}
