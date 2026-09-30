import { formatPoints } from '../../lib/format'
import { buttonSecondary } from './styles'

interface PaginationProps {
  page: number
  totalPages: number
  total: number
  onPageChange: (page: number) => void
  /** Nome acessível da navegação (ex.: "Paginação de usuários"). */
  label: string
  disabled?: boolean
}

/** "Anterior / Página X de Y / Próxima". Não renderiza quando há só uma página. */
export function Pagination({ page, totalPages, total, onPageChange, label, disabled = false }: PaginationProps) {
  if (totalPages <= 1) return null
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-2">
      <button
        type="button"
        className={buttonSecondary}
        onClick={() => onPageChange(page - 1)}
        disabled={disabled || page <= 1}
      >
        Anterior
      </button>
      <p className="text-sm text-ink-muted" aria-live="polite">
        Página {formatPoints(page)} de {formatPoints(totalPages)}
        <span className="hidden sm:inline"> · {formatPoints(total)} registros</span>
      </p>
      <button
        type="button"
        className={buttonSecondary}
        onClick={() => onPageChange(page + 1)}
        disabled={disabled || page >= totalPages}
      >
        Próxima
      </button>
    </nav>
  )
}
