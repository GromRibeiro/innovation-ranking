import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getAuditLogs, type AuditLog, type AuditLogsParams } from '../services/adminApi'
import type { ApiError, Page } from '../services/api'
import { adminKeys } from './queryKeys'

/** Auditoria paginada (mais recentes primeiro), com filtros de ação e período. */
export function useAuditLogs(params: AuditLogsParams) {
  return useQuery<Page<AuditLog>, ApiError>({
    queryKey: adminKeys.auditList(params),
    queryFn: ({ signal }) => getAuditLogs(params, signal),
    placeholderData: keepPreviousData,
  })
}
