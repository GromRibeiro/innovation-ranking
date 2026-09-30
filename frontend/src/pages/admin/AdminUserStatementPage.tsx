import TuneRounded from '@mui/icons-material/TuneRounded'
import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { AdjustPointsModal } from '../../components/admin/AdjustPointsModal'
import { RevertEventDialog } from '../../components/admin/RevertEventDialog'
import { StatementEventsTable } from '../../components/admin/StatementEventsTable'
import { StatementSummary } from '../../components/admin/StatementSummary'
import { EmptyState } from '../../components/feedback/EmptyState'
import { ErrorState } from '../../components/feedback/ErrorState'
import { ListSkeleton } from '../../components/feedback/ListSkeleton'
import { Icon } from '../../components/ui/Icon'
import { Pagination } from '../../components/ui/Pagination'
import { buttonPrimary, linkClass } from '../../components/ui/styles'
import { useAdjustPoints } from '../../hooks/useAdjustPoints'
import { useRevertEvent } from '../../hooks/useRevertEvent'
import { useToast } from '../../hooks/useToast'
import { useUserHistory } from '../../hooks/useUserHistory'
import { getErrorMessage } from '../../lib/errorMessages'
import { formatSignedPoints } from '../../lib/format'
import type { AdjustPointsInput } from '../../services/adminApi'
import type { HistoryEvent } from '../../services/usersApi'

/** Extrato do usuário (admin): totais, eventos paginados, ajuste e estorno. */
export function AdminUserStatementPage() {
  const { userId: userIdParam } = useParams()
  const location = useLocation()
  const userId = Number(userIdParam)
  const validId = Number.isInteger(userId) && userId > 0
  const [page, setPage] = useState(1)
  const [adjusting, setAdjusting] = useState(false)
  const [reverting, setReverting] = useState<HistoryEvent | null>(null)
  const toast = useToast()
  const historyQuery = useUserHistory(userId, page)
  const adjustMutation = useAdjustPoints()
  const revertMutation = useRevertEvent()

  const backLink = (
    <Link to="/admin/usuarios" state={location.state} className={`${linkClass} inline-flex min-h-11 items-center`}>
      <span aria-hidden="true">←&nbsp;</span>Voltar para usuários
    </Link>
  )

  if (!validId) {
    return (
      <div className="space-y-4">
        {backLink}
        <ErrorState title="Usuário inválido" message="O identificador do usuário na URL não é válido." />
      </div>
    )
  }

  if (historyQuery.isPending) {
    return (
      <div className="space-y-4">
        {backLink}
        <ListSkeleton label="Carregando extrato" rows={5} />
      </div>
    )
  }

  if (historyQuery.isError) {
    return (
      <div className="space-y-4">
        {backLink}
        <ErrorState
          title="Não foi possível carregar o extrato"
          message={getErrorMessage(historyQuery.error)}
          onRetry={() => void historyQuery.refetch()}
          isRetrying={historyQuery.isFetching}
        />
      </div>
    )
  }

  const history = historyQuery.data
  const userName = history.user.name

  const closeAdjust = () => {
    setAdjusting(false)
    adjustMutation.reset()
  }

  const closeRevert = () => {
    setReverting(null)
    revertMutation.reset()
  }

  const handleAdjust = (input: AdjustPointsInput) => {
    adjustMutation.mutate(
      { userId, ...input },
      {
        onSuccess: (response) => {
          toast.success(`Ajuste de ${formatSignedPoints(response.event.points)} pontos lançado para ${userName}.`)
          closeAdjust()
        },
      },
    )
  }

  const handleRevert = (justification: string) => {
    if (!reverting) return
    revertMutation.mutate(
      { eventId: reverting.id, userId, justification },
      {
        onSuccess: (response) => {
          toast.success(
            `Estorno de ${formatSignedPoints(response.event.points)} pontos lançado (evento #${response.reversedEvent.id}).`,
          )
          closeRevert()
        },
      },
    )
  }

  return (
    <section aria-labelledby="statement-heading" className="space-y-6">
      {backLink}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 id="statement-heading" className="text-xl font-semibold break-words text-ink">
            Extrato de {userName}
          </h2>
          <p className="text-sm text-ink-muted">{history.user.department}</p>
        </div>
        <button type="button" className={`${buttonPrimary} w-full sm:w-auto`} onClick={() => setAdjusting(true)}>
          <Icon icon={TuneRounded} className="text-lg" />
          Ajustar pontos
        </button>
      </div>

      <StatementSummary history={history} />

      <section aria-labelledby="events-heading" className="space-y-3">
        <h3 id="events-heading" className="text-base font-semibold text-ink">
          Eventos de pontuação
        </h3>
        {history.events.items.length === 0 ? (
          <EmptyState title="Nenhum evento de pontuação" description="Este usuário ainda não tem lançamentos." />
        ) : (
          <div
            aria-busy={historyQuery.isPlaceholderData}
            className={`space-y-4 ${historyQuery.isPlaceholderData ? 'opacity-60' : ''}`}
          >
            <StatementEventsTable events={history.events.items} onRevert={setReverting} />
            <Pagination
              label="Paginação do extrato"
              page={history.events.page}
              totalPages={history.events.totalPages}
              total={history.events.total}
              onPageChange={setPage}
              disabled={historyQuery.isPlaceholderData}
            />
          </div>
        )}
      </section>

      {adjusting && (
        <AdjustPointsModal
          userName={userName}
          currentTotal={history.totalPoints}
          onSubmit={handleAdjust}
          onClose={closeAdjust}
          isSubmitting={adjustMutation.isPending}
          errorMessage={adjustMutation.isError ? getErrorMessage(adjustMutation.error) : null}
        />
      )}

      {reverting && (
        <RevertEventDialog
          event={reverting}
          userName={userName}
          onConfirm={handleRevert}
          onClose={closeRevert}
          isSubmitting={revertMutation.isPending}
          errorMessage={revertMutation.isError ? getErrorMessage(revertMutation.error) : null}
        />
      )}
    </section>
  )
}
