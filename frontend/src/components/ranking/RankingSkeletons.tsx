const PULSE = 'animate-pulse rounded-lg bg-surface-muted motion-reduce:animate-none'

/** Placeholder de carregamento do pódio. */
export function PodiumSkeleton() {
  return (
    <div
      role="status"
      aria-label="Carregando pódio"
      className="flex flex-col gap-3 md:flex-row md:items-end md:justify-center md:gap-4"
    >
      <div className={`h-20 md:order-2 md:h-44 md:w-1/3 md:max-w-60 ${PULSE}`} />
      <div className={`h-20 md:order-1 md:h-32 md:w-1/3 md:max-w-60 ${PULSE}`} />
      <div className={`h-20 md:order-3 md:h-24 md:w-1/3 md:max-w-60 ${PULSE}`} />
      <span className="sr-only">Carregando pódio…</span>
    </div>
  )
}

interface RankingTableSkeletonProps {
  rows?: number
}

/** Placeholder de carregamento da classificação. */
export function RankingTableSkeleton({ rows = 5 }: RankingTableSkeletonProps) {
  return (
    <div role="status" aria-label="Carregando classificação" className="space-y-2">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={`h-14 ${PULSE}`} />
      ))}
      <span className="sr-only">Carregando classificação…</span>
    </div>
  )
}

/**
 * Placeholder dos gráficos do período (abas + área do gráfico). Fica fora do
 * InsightsChart para servir de fallback do lazy() sem carregar o Recharts.
 */
export function InsightsChartSkeleton() {
  return (
    <div role="status" aria-label="Carregando gráficos do período" className="space-y-3">
      <div className="grid grid-cols-2 gap-1">
        <div className={`h-11 ${PULSE}`} />
        <div className={`h-11 ${PULSE}`} />
        <div className={`h-11 ${PULSE}`} />
        <div className={`h-11 ${PULSE}`} />
      </div>
      <div className={`h-60 ${PULSE}`} />
      <span className="sr-only">Carregando gráficos do período…</span>
    </div>
  )
}
