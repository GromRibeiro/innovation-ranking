import { useQuery } from '@tanstack/react-query'
import { getScoringRules, type ScoringRule } from '../services/adminApi'
import type { ApiError } from '../services/api'
import { adminKeys } from './queryKeys'

/** Pesos vigentes de cada tipo de evento automático. */
export function useScoringRules() {
  return useQuery<ScoringRule[], ApiError>({
    queryKey: adminKeys.rules(),
    queryFn: ({ signal }) => getScoringRules(signal),
  })
}
