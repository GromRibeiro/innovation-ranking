import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded'
import RefreshRounded from '@mui/icons-material/RefreshRounded'
import { Icon } from '../ui/Icon'

interface ErrorStateProps {
  title?: string
  message: string
  onRetry?: () => void
  isRetrying?: boolean
}

/** Estado de erro com botão "Tentar novamente". */
export function ErrorState({
  title = 'Algo deu errado',
  message,
  onRetry,
  isRetrying = false,
}: ErrorStateProps) {
  return (
    <div role="alert" className="rounded-lg border border-danger bg-surface px-4 py-6 text-center">
      <Icon icon={ErrorOutlineRounded} className="mb-1 text-3xl text-danger" />
      <p className="font-semibold text-danger">{title}</p>
      <p className="mt-1 text-sm text-ink-muted">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          disabled={isRetrying}
          className="mt-4 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md bg-primary px-4 text-sm font-semibold text-surface hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Icon icon={RefreshRounded} className={`text-lg ${isRetrying ? 'motion-safe:animate-spin' : ''}`} />
          {isRetrying ? 'Tentando novamente…' : 'Tentar novamente'}
        </button>
      )}
    </div>
  )
}
