const PULSE = 'animate-pulse rounded-lg bg-surface-muted motion-reduce:animate-none'

interface ListSkeletonProps {
  /** Nome acessível, ex.: "Carregando usuários". */
  label: string
  rows?: number
  rowClassName?: string
}

/** Placeholder genérico de carregamento para listas e tabelas. */
export function ListSkeleton({ label, rows = 4, rowClassName = 'h-16' }: ListSkeletonProps) {
  return (
    <div role="status" aria-label={label} className="space-y-2">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={`${rowClassName} ${PULSE}`} />
      ))}
      <span className="sr-only">{label}…</span>
    </div>
  )
}
