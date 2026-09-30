import { useId, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { UserList } from '../../components/admin/UserList'
import { EmptyState } from '../../components/feedback/EmptyState'
import { ErrorState } from '../../components/feedback/ErrorState'
import { ListSkeleton } from '../../components/feedback/ListSkeleton'
import { Pagination } from '../../components/ui/Pagination'
import { inputClass, labelClass } from '../../components/ui/styles'
import { useAdminUsers } from '../../hooks/useAdminUsers'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { getErrorMessage } from '../../lib/errorMessages'

export const ADMIN_USERS_PAGE_SIZE = 20
const SEARCH_MAX = 100

/** Estado da lista guardado no link do extrato para o "Voltar". */
export interface UsersListState {
  search: string
  page: number
}

function readListState(state: unknown): UsersListState {
  const candidate = (state ?? {}) as Partial<UsersListState>
  return {
    search: typeof candidate.search === 'string' ? candidate.search : '',
    page: typeof candidate.page === 'number' && candidate.page > 0 ? candidate.page : 1,
  }
}

/** Usuários: busca com debounce (nome, e-mail ou departamento) e paginação. */
export function AdminUsersPage() {
  const location = useLocation()
  const searchId = useId()
  const [initial] = useState(() => readListState(location.state))
  const [searchText, setSearchText] = useState(initial.search)
  const search = useDebouncedValue(searchText.trim())
  // A página pertence à busca em que foi escolhida: nova busca → página 1.
  const [pageState, setPageState] = useState({ search: initial.search.trim(), page: initial.page })
  const page = pageState.search === search ? pageState.page : 1

  const query = useAdminUsers({ search, page, pageSize: ADMIN_USERS_PAGE_SIZE })
  const listState: UsersListState = { search: searchText, page }

  return (
    <section aria-labelledby="admin-users-heading" className="space-y-4">
      <h2 id="admin-users-heading" className="text-xl font-semibold text-ink">
        Usuários
      </h2>

      <div role="search">
        <label htmlFor={searchId} className={labelClass}>
          Buscar usuário
        </label>
        <input
          id={searchId}
          type="search"
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
          maxLength={SEARCH_MAX}
          placeholder="Nome, e-mail ou departamento"
          className={`${inputClass} mt-1 sm:max-w-sm`}
        />
      </div>

      {query.isPending && <ListSkeleton label="Carregando usuários" rows={5} />}

      {query.isError && (
        <ErrorState
          title="Não foi possível carregar os usuários"
          message={getErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
        />
      )}

      {query.isSuccess && query.data.items.length === 0 && (
        <EmptyState
          title="Nenhum usuário encontrado"
          description={search ? `Nenhum resultado para “${search}”. Tente outro termo.` : undefined}
        />
      )}

      {query.isSuccess && query.data.items.length > 0 && (
        <div aria-busy={query.isPlaceholderData} className={`space-y-4 ${query.isPlaceholderData ? 'opacity-60' : ''}`}>
          {query.isPlaceholderData && (
            <p role="status" className="text-sm text-ink-muted">
              Atualizando lista…
            </p>
          )}
          <UserList users={query.data.items} linkState={listState} />
          <Pagination
            label="Paginação de usuários"
            page={query.data.page}
            totalPages={query.data.totalPages}
            total={query.data.total}
            onPageChange={(next) => setPageState({ search, page: next })}
            disabled={query.isPlaceholderData}
          />
        </div>
      )}
    </section>
  )
}
