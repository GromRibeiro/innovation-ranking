import { lazy, Suspense } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EmptyState } from '../components/feedback/EmptyState'
import { ErrorState } from '../components/feedback/ErrorState'
import EventBusyRounded from '@mui/icons-material/EventBusyRounded'
import { InsightsCard } from '../components/ranking/InsightsCard'
import { InsightsChartSkeleton } from '../components/ranking/RankingSkeletons'
import { PeriodFilter } from '../components/ranking/PeriodFilter'
import { Podium } from '../components/ranking/Podium'
import { EMPTY_RANKING_TITLE, RankingTable } from '../components/ranking/RankingTable'
import { PodiumSkeleton, RankingTableSkeleton } from '../components/ranking/RankingSkeletons'
import { useRanking } from '../hooks/useRanking'
import { useRankingInsights } from '../hooks/useRankingInsights'
import { useRankingPeriods } from '../hooks/useRankingPeriods'
import { getErrorMessage } from '../lib/errorMessages'
import { formatDateTime } from '../lib/format'
import {
  describeFilter,
  filterToRankingParams,
  filterToSearchParams,
  normalizeFilter,
  parseFilter,
  type RankingFilter,
} from '../lib/period'

/**
 * Gráficos carregados sob demanda: o Recharts (~100 kB gzip) fica num chunk
 * separado e não atrasa o ranking, que aparece antes.
 */
const InsightsChart = lazy(() =>
  import('../components/ranking/InsightsChart').then((module) => ({ default: module.InsightsChart })),
)

/** Quantidade de colaboradores exibidos (máximo aceito pela API: 100). */
export const RANKING_LIMIT = 50

/**
 * Container da tela de ranking: lê/escreve o filtro na URL, chama os hooks
 * e repassa dados aos componentes puros.
 */
export function RankingPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const periodsQuery = useRankingPeriods()
  const current = periodsQuery.data?.current

  const parsed = parseFilter(searchParams)
  const filter = current ? normalizeFilter(parsed, current) : parsed
  const rankingQuery = useRanking(filterToRankingParams(filter, RANKING_LIMIT))

  const handleFilterChange = (next: RankingFilter) => setSearchParams(filterToSearchParams(next))

  return (
    <div className="space-y-6">
      <div>
        <h1 aria-describedby="ranking-period-label" className="text-2xl font-bold text-ink sm:text-3xl">Ranking de colaboradores</h1>
        <p id="ranking-period-label" className="mt-1 text-ink-muted">{describeFilter(filter, current)}</p>
      </div>

      {/*
        Mobile (ordem do DOM): filtro → resumo e gráficos → ranking.
        lg+: filtro e ranking na coluna principal; resumo e gráficos na coluna
        lateral, começando na altura do filtro (row-span-2). A segunda linha é
        1fr para que a altura extra da lateral não abra espaço sob o filtro.
        Sem sticky: card + gráficos passam da altura da tela e o fim ficaria inalcançável.
      */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr] lg:items-start">
        <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
          <PeriodFilter value={filter} periods={periodsQuery.data} onChange={handleFilterChange} />

          {periodsQuery.isError && (
            <ErrorState
              title="Não foi possível carregar os períodos"
              message="Os filtros de meses anteriores e anual podem ficar incompletos."
              onRetry={() => void periodsQuery.refetch()}
              isRetrying={periodsQuery.isFetching}
            />
          )}
        </div>
        <div className="min-w-0 space-y-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <RankingInsights filter={filter} />
        </div>
        <div className="min-w-0 lg:col-start-1 lg:row-start-2">
          <RankingContent query={rankingQuery} />
        </div>
      </div>
    </div>
  )
}

/**
 * Resumo do período + gráficos: query própria (uma falha não derruba o ranking),
 * compartilhada pelos dois componentes (mesma queryKey, um único request).
 * Em erro, só o card mostra o aviso com "Tentar novamente"; os gráficos saem
 * da tela para não duplicar a mensagem.
 */
function RankingInsights({ filter }: { filter: RankingFilter }) {
  const query = useRankingInsights(filter)
  const state = {
    data: query.data,
    isLoading: query.isPending,
    errorMessage: query.isError ? getErrorMessage(query.error) : null,
    onRetry: () => void query.refetch(),
    isRetrying: query.isFetching,
    isUpdating: query.isPlaceholderData,
  }
  return (
    <>
      <InsightsCard {...state} />
      {!query.isError && (
        <Suspense
          fallback={
            <div className="rounded-lg border border-line bg-surface p-4 sm:p-5">
              <InsightsChartSkeleton />
            </div>
          }
        >
          <InsightsChart {...state} />
        </Suspense>
      )}
    </>
  )
}

function RankingContent({ query }: { query: ReturnType<typeof useRanking> }) {
  if (query.isPending) {
    return (
      <div className="space-y-6">
        <PodiumSkeleton />
        <RankingTableSkeleton />
      </div>
    )
  }

  if (query.isError) {
    return (
      <ErrorState
        title="Não foi possível carregar o ranking"
        message={query.error.message}
        onRetry={() => void query.refetch()}
        isRetrying={query.isFetching}
      />
    )
  }

  const { data, isPlaceholderData } = query
  if (data.items.length === 0) {
    return (
      <EmptyState
        icon={EventBusyRounded}
        title={EMPTY_RANKING_TITLE}
        description="Quando houver ideias enviadas, aprovadas ou implementadas no período, os colaboradores aparecerão aqui."
      />
    )
  }

  return (
    <div aria-busy={isPlaceholderData} className={`space-y-8 ${isPlaceholderData ? 'opacity-60' : ''}`}>
      {isPlaceholderData && (
        <p role="status" className="text-sm text-ink-muted">
          Atualizando ranking…
        </p>
      )}
      <Podium items={data.items} />
      <RankingTable items={data.items} />
      <p className="text-xs text-ink-muted">
        Exibindo {data.items.length} de {data.totalParticipants} participantes · Atualizado em{' '}
        {formatDateTime(data.generatedAt)}
      </p>
    </div>
  )
}
