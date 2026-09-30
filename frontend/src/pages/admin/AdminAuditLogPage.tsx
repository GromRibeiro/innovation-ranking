import { useState } from 'react'
import { AuditLogFilters } from '../../components/admin/AuditLogFilters'
import { AuditLogTable } from '../../components/admin/AuditLogTable'
import { EMPTY_AUDIT_FILTERS, type AuditFilterValues } from '../../components/admin/auditFilters'
import { EmptyState } from '../../components/feedback/EmptyState'
import { ErrorState } from '../../components/feedback/ErrorState'
import { ListSkeleton } from '../../components/feedback/ListSkeleton'
import { Pagination } from '../../components/ui/Pagination'
import { useAuditLogs } from '../../hooks/useAuditLogs'
import { toIsoRange, validateDateInputRange } from '../../lib/dateRange'
import { getErrorMessage } from '../../lib/errorMessages'

export const AUDIT_PAGE_SIZE = 20

function filtersKey(filters: AuditFilterValues): string {
  return `${filters.action}|${filters.from}|${filters.to}`
}

/** Auditoria: filtros por ação e período + paginação. */
export function AdminAuditLogPage() {
  const [filters, setFilters] = useState<AuditFilterValues>(EMPTY_AUDIT_FILTERS)
  // Só filtros válidos chegam à API; um período inválido mantém o último válido.
  const [applied, setApplied] = useState<AuditFilterValues>(EMPTY_AUDIT_FILTERS)
  const [pageState, setPageState] = useState({ key: filtersKey(EMPTY_AUDIT_FILTERS), page: 1 })
  const rangeError = validateDateInputRange(filters)
  const appliedKey = filtersKey(applied)
  const page = pageState.key === appliedKey ? pageState.page : 1

  const query = useAuditLogs({
    action: applied.action || undefined,
    ...toIsoRange(applied),
    page,
    pageSize: AUDIT_PAGE_SIZE,
  })

  const handleFiltersChange = (next: AuditFilterValues) => {
    setFilters(next)
    if (validateDateInputRange(next) === null) setApplied(next)
  }

  const hasFilters = appliedKey !== filtersKey(EMPTY_AUDIT_FILTERS)

  return (
    <section aria-labelledby="audit-heading" className="space-y-4">
      <h2 id="audit-heading" className="text-xl font-semibold text-ink">
        Auditoria
      </h2>
      <AuditLogFilters value={filters} onChange={handleFiltersChange} error={rangeError} />

      {query.isPending && <ListSkeleton label="Carregando auditoria" rows={5} />}

      {query.isError && (
        <ErrorState
          title="Não foi possível carregar a auditoria"
          message={getErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
        />
      )}

      {query.isSuccess && query.data.items.length === 0 && (
        <EmptyState
          title="Nenhum registro de auditoria"
          description={
            hasFilters
              ? 'Nenhuma ação corresponde aos filtros selecionados.'
              : 'Ajustes, estornos e alterações de peso aparecerão aqui.'
          }
        />
      )}

      {query.isSuccess && query.data.items.length > 0 && (
        <div aria-busy={query.isPlaceholderData} className={`space-y-4 ${query.isPlaceholderData ? 'opacity-60' : ''}`}>
          <AuditLogTable logs={query.data.items} />
          <Pagination
            label="Paginação da auditoria"
            page={query.data.page}
            totalPages={query.data.totalPages}
            total={query.data.total}
            onPageChange={(next) => setPageState({ key: appliedKey, page: next })}
            disabled={query.isPlaceholderData}
          />
        </div>
      )}
    </section>
  )
}
