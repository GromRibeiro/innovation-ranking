import InboxRounded from '@mui/icons-material/InboxRounded'
import type { SvgIconComponent } from '@mui/icons-material'
import { Icon } from '../ui/Icon'

interface EmptyStateProps {
  title: string
  description?: string
  /** Ícone decorativo (padrão: caixa vazia). */
  icon?: SvgIconComponent
}

/** Estado vazio genérico (ex.: período sem pontuação). */
export function EmptyState({ title, description, icon = InboxRounded }: EmptyStateProps) {
  return (
    <section
      aria-label={title}
      className="rounded-lg border border-dashed border-line bg-surface-muted px-4 py-10 text-center"
    >
      <Icon icon={icon} className="mb-2 text-4xl text-ink-muted" />
      <p className="text-base font-semibold text-ink">{title}</p>
      {description && <p className="mt-2 text-sm text-ink-muted">{description}</p>}
    </section>
  )
}
