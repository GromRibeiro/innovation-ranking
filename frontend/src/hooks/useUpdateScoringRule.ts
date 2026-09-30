import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  updateScoringRule,
  type ConfigurableEventType,
  type UpdateScoringRuleInput,
  type UpdateScoringRuleResponse,
} from '../services/adminApi'
import type { ApiError } from '../services/api'
import { adminKeys } from './queryKeys'

export interface UpdateScoringRuleVariables extends UpdateScoringRuleInput {
  eventType: ConfigurableEventType
}

/**
 * Altera um peso. Não mexe no ranking: eventos passados guardam o snapshot
 * do peso (nada é recalculado). Atualiza as regras e a auditoria.
 */
export function useUpdateScoringRule() {
  const queryClient = useQueryClient()
  return useMutation<UpdateScoringRuleResponse, ApiError, UpdateScoringRuleVariables>({
    mutationFn: ({ eventType, points, justification }) =>
      updateScoringRule(eventType, { points, justification }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: adminKeys.rules() }),
        queryClient.invalidateQueries({ queryKey: adminKeys.audit() }),
      ]),
  })
}
