import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ApiError } from '../services/api'
import { changeIdeaStatus, type IdeaMutationResponse, type IdeaStatus } from '../services/ideasApi'
import { invalidateScoreQueries } from './invalidation'
import { ideaKeys } from './queryKeys'

export interface ChangeIdeaStatusInput {
  ideaId: number
  status: IdeaStatus
}

/**
 * Simula a avaliação da ideia. Mesmo em erro (transição inválida, conflito)
 * a lista é recarregada, pois o status no servidor pode ter mudado.
 */
export function useChangeIdeaStatus() {
  const queryClient = useQueryClient()
  return useMutation<IdeaMutationResponse, ApiError, ChangeIdeaStatusInput>({
    mutationFn: ({ ideaId, status }) => changeIdeaStatus(ideaId, status),
    onSuccess: (response) => invalidateScoreQueries(queryClient, response.idea.authorId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ideaKeys.all }),
  })
}
