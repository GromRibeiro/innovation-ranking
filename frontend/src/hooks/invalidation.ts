import type { QueryClient } from '@tanstack/react-query'
import { adminKeys, historyKeys, rankingKeys } from './queryKeys'

/**
 * Tudo que muda quando a pontuação de um usuário muda: ranking (todos os
 * períodos), extrato do usuário, totais da lista de usuários e auditoria.
 */
export function invalidateScoreQueries(queryClient: QueryClient, userId?: number): Promise<unknown> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: rankingKeys.all }),
    queryClient.invalidateQueries({
      queryKey: userId === undefined ? historyKeys.all : historyKeys.user(userId),
    }),
    queryClient.invalidateQueries({ queryKey: adminKeys.users() }),
    queryClient.invalidateQueries({ queryKey: adminKeys.audit() }),
  ])
}
