import { useMutation, useQueryClient } from '@tanstack/react-query'
import { adjustPoints, type AdjustPointsInput, type AdjustPointsResponse } from '../services/adminApi'
import type { ApiError } from '../services/api'
import { invalidateScoreQueries } from './invalidation'

export interface AdjustPointsVariables extends AdjustPointsInput {
  userId: number
}

/** Ajuste manual (MANUAL_ADJUSTMENT), positivo ou negativo, com justificativa. */
export function useAdjustPoints() {
  const queryClient = useQueryClient()
  return useMutation<AdjustPointsResponse, ApiError, AdjustPointsVariables>({
    mutationFn: ({ userId, points, justification }) => adjustPoints(userId, { points, justification }),
    onSuccess: (_response, { userId }) => invalidateScoreQueries(queryClient, userId),
  })
}
