import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ApiError } from '../services/api'
import { createIdea, type CreateIdeaInput, type IdeaMutationResponse } from '../services/ideasApi'
import { invalidateScoreQueries } from './invalidation'
import { ideaKeys } from './queryKeys'

/** Envia uma ideia (gera IDEA_SUBMITTED) e atualiza a lista e o ranking. */
export function useCreateIdea() {
  const queryClient = useQueryClient()
  return useMutation<IdeaMutationResponse, ApiError, CreateIdeaInput>({
    mutationFn: createIdea,
    onSuccess: (response) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ideaKeys.all }),
        invalidateScoreQueries(queryClient, response.idea.authorId),
      ]),
  })
}
