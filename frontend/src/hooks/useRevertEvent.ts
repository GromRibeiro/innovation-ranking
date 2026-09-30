import { useMutation, useQueryClient } from '@tanstack/react-query'
import { revertEvent, type RevertEventResponse } from '../services/adminApi'
import type { ApiError } from '../services/api'
import { invalidateScoreQueries } from './invalidation'
import { historyKeys } from './queryKeys'

export interface RevertEventVariables {
  eventId: number
  /** Dono do evento: usado para invalidar o extrato certo. */
  userId: number
  justification: string
}

/**
 * Estorno (REVERSAL). Em 409 (já estornado) o extrato é recarregado para
 * mostrar a marca de "estornado" e desabilitar o botão.
 */
export function useRevertEvent() {
  const queryClient = useQueryClient()
  return useMutation<RevertEventResponse, ApiError, RevertEventVariables>({
    mutationFn: ({ eventId, justification }) => revertEvent(eventId, justification),
    onSuccess: (_response, { userId }) => invalidateScoreQueries(queryClient, userId),
    onError: (error, { userId }) => {
      if (error.code === 'EVENT_ALREADY_REVERSED') {
        void queryClient.invalidateQueries({ queryKey: historyKeys.user(userId) })
      }
    },
  })
}
