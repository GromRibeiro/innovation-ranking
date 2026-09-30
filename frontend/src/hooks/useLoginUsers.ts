import { useQuery } from '@tanstack/react-query'
import type { ApiError } from '../services/api'
import { getLoginUsers, type LoginUserOption } from '../services/authApi'
import { authKeys } from './queryKeys'

/** Usuários do seletor do login mock (rota pública). */
export function useLoginUsers() {
  return useQuery<LoginUserOption[], ApiError>({
    queryKey: authKeys.users(),
    queryFn: ({ signal }) => getLoginUsers(signal),
    staleTime: 5 * 60_000,
  })
}
