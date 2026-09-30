import { useId } from 'react'
import { formatDateTime, formatPoints, formatSignedPercent } from '../../lib/format'
import { getPointsVariation, isEmptyInsightsPeriod, sortCategoryCounts } from '../../lib/insights'
import { getCategoryLabel } from '../../lib/labels'
import type { InsightsProvider, RankingInsightsResponse } from '../../services/insightsApi'
import { ErrorState } from '../feedback/ErrorState'

export const INSIGHTS_TITLE = 'Resumo do período'

const PROVIDER_BADGE: Record<InsightsProvider, { label: string; description: string; className: string }> = {
  claude: {
    label: 'Gerado por IA',
    description:
      'Texto gerado por IA a partir de números agregados e pseudonimizados do período: nenhum nome ou e-mail é enviado.',
    className: 'border-primary bg-primary-soft text-primary-dark',
  },
  heuristic: {
    label: 'Resumo automático',
    description:
      'Resumo calculado automaticamente a partir de números agregados e pseudonimizados do período, sem nomes nem e-mails.',
    className: 'border-line bg-surface-muted text-ink-muted',
  },
}

interface InsightsCardProps {
  /** Resposta de GET /ranking/insights (ausente enquanto carrega ou após erro). */
  data?: RankingInsightsResponse
  isLoading?: boolean
  /** Mensagem pt-BR do erro; quando presente, o card mostra o estado de erro. */
  errorMessage?: string | null
  onRetry?: () => void
  isRetrying?: boolean
  /** Dados de outro período exibidos enquanto o novo resumo carrega. */
  isUpdating?: boolean
}

/**
 * Card com o resumo do período (IA ou heurístico). Componente puro: recebe
 * os dados e os estados por props. É independente do ranking; um erro aqui
 * fica contido no card.
 */
export function InsightsCard({
  data,
  isLoading = false,
  errorMessage = null,
  onRetry,
  isRetrying = false,
  isUpdating = false,
}: InsightsCardProps) {
  const headingId = useId()
  const badgeDescriptionId = useId()
  const badge = data ? PROVIDER_BADGE[data.provider] : null

  return (
    <section
      aria-labelledby={headingId}
      aria-busy={isLoading || isUpdating}
      className="rounded-lg border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={headingId} className="text-lg font-semibold text-ink">
          {INSIGHTS_TITLE}
        </h2>
        {badge && !errorMessage && (
          <span
            aria-describedby={badgeDescriptionId}
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
          >
            {badge.label}
          </span>
        )}
      </div>

      <div className="mt-3">
        <InsightsBody
          data={data}
          isLoading={isLoading}
          errorMessage={errorMessage}
          onRetry={onRetry}
          isRetrying={isRetrying}
          isUpdating={isUpdating}
        />
      </div>

      {badge && data && !errorMessage && (
        <footer className="mt-4 border-t border-line pt-3 text-xs text-ink-muted">
          <p id={badgeDescriptionId}>{badge.description}</p>
          <p className="mt-1">Gerado em {formatDateTime(data.generatedAt)}</p>
        </footer>
      )}
    </section>
  )
}

function InsightsBody({ data, isLoading, errorMessage, onRetry, isRetrying, isUpdating }: InsightsCardProps) {
  if (errorMessage) {
    return (
      <ErrorState
        title="Não foi possível carregar o resumo do período"
        message={`${errorMessage} O ranking continua disponível.`}
        onRetry={onRetry}
        isRetrying={isRetrying}
      />
    )
  }

  if (isLoading || !data) return <InsightsSkeleton />

  const { insights, stats } = data

  if (isEmptyInsightsPeriod(stats)) {
    return (
      <div className="rounded-md border border-dashed border-line bg-surface-muted px-4 py-6 text-center">
        <p className="font-semibold text-ink">{insights.headline}</p>
        {insights.highlights.map((text, index) => (
          <p key={`${index}-${text}`} className="mt-1 text-sm text-ink-muted">
            {text}
          </p>
        ))}
      </div>
    )
  }

  const variation = getPointsVariation(stats)
  const categories = sortCategoryCounts(stats.ideas.byCategory)
  const figures = [
    { label: 'Pontos', value: formatPoints(stats.totals.points) },
    { label: 'Participantes', value: formatPoints(stats.totals.participants) },
    { label: 'Ideias enviadas', value: formatPoints(stats.ideas.submitted) },
    ...(variation === null
      ? []
      : [{ label: `Pontos vs. ${stats.previousPeriod.periodLabel}`, value: formatSignedPercent(variation) }]),
  ]

  return (
    <div className={`space-y-4 ${isUpdating ? 'opacity-60' : ''}`}>
      {isUpdating && (
        <p role="status" className="text-sm text-ink-muted">
          Atualizando resumo…
        </p>
      )}
      <p className="font-semibold break-words text-ink">{insights.headline}</p>

      <dl className="grid grid-cols-2 gap-2">
        {figures.map((figure) => (
          <div key={figure.label} className="min-w-0 rounded-md bg-surface-muted px-3 py-2">
            <dt className="text-xs break-words text-ink-muted">{figure.label}</dt>
            <dd className="text-lg font-bold text-ink">{figure.value}</dd>
          </div>
        ))}
      </dl>

      <ul aria-label="Destaques do período" className="list-disc space-y-1 pl-5 text-sm text-ink">
        {insights.highlights.map((text, index) => (
          <li key={`${index}-${text}`} className="break-words">
            {text}
          </li>
        ))}
      </ul>

      {categories.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-ink">Ideias por categoria</h3>
          <ul aria-label="Ideias por categoria" className="mt-2 flex flex-wrap gap-2">
            {categories.map((item) => (
              <li
                key={item.category ?? 'none'}
                className="rounded-md border border-line bg-surface px-2 py-0.5 text-xs text-ink"
              >
                {getCategoryLabel(item.category)}: <span className="font-semibold">{formatPoints(item.count)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

const PULSE = 'animate-pulse rounded-md bg-surface-muted motion-reduce:animate-none'

/** Placeholder do card enquanto o resumo carrega. */
export function InsightsSkeleton() {
  return (
    <div role="status" aria-label="Carregando resumo do período" className="space-y-3">
      <div className={`h-5 w-3/4 ${PULSE}`} />
      <div className="grid grid-cols-2 gap-2">
        <div className={`h-14 ${PULSE}`} />
        <div className={`h-14 ${PULSE}`} />
        <div className={`h-14 ${PULSE}`} />
        <div className={`h-14 ${PULSE}`} />
      </div>
      <div className={`h-4 ${PULSE}`} />
      <div className={`h-4 w-5/6 ${PULSE}`} />
      <span className="sr-only">Carregando resumo do período…</span>
    </div>
  )
}
