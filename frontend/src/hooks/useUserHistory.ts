import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { ApiError } from '../services/api'
import { getUserHistory, type UserHistory } from '../services/usersApi'
import { historyKeys } from './queryKeys'

export const HISTORY_PAGE_SIZE = 20

/** Extrato do usuário (totais mensais + eventos paginados). */
export function useUserHistory(userId: number, page: number, pageSize = HISTORY_PAGE_SIZE) {
  return useQuery<UserHistory, ApiError>({
    queryKey: historyKeys.page(userId, page, pageSize),
    queryFn: ({ signal }) => getUserHistory(userId, { page, pageSize }, signal),
    placeholderData: keepPreviousData,
    enabled: Number.isInteger(userId) && userId > 0,
  })
}
