import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getAdminUsers, type AdminUser, type AdminUsersParams } from '../services/adminApi'
import type { ApiError, Page } from '../services/api'
import { adminKeys } from './queryKeys'

/** Lista paginada de usuários (admin). Mantém a página anterior enquanto carrega. */
export function useAdminUsers(params: AdminUsersParams) {
  return useQuery<Page<AdminUser>, ApiError>({
    queryKey: adminKeys.userList(params),
    queryFn: ({ signal }) => getAdminUsers(params, signal),
    placeholderData: keepPreviousData,
  })
}
