import CancelRounded from '@mui/icons-material/CancelRounded'
import RocketLaunchRounded from '@mui/icons-material/RocketLaunchRounded'
import SendRounded from '@mui/icons-material/SendRounded'
import ThumbUpAltRounded from '@mui/icons-material/ThumbUpAltRounded'
import type { SvgIconComponent } from '@mui/icons-material'
import { IDEA_STATUS_LABELS } from '../../lib/labels'
import type { IdeaStatus } from '../../services/ideasApi'
import { Icon } from '../ui/Icon'

const STATUS_STYLE: Record<IdeaStatus, { className: string; icon: SvgIconComponent }> = {
  SUBMITTED: { className: 'border-line bg-surface-muted text-ink', icon: SendRounded },
  APPROVED_FOR_EVALUATION: { className: 'border-primary bg-primary-soft text-primary-dark', icon: ThumbUpAltRounded },
  IMPLEMENTED: { className: 'border-success bg-success-soft text-success', icon: RocketLaunchRounded },
  REJECTED: { className: 'border-danger bg-danger-soft text-danger', icon: CancelRounded },
}

/** Badge do status da ideia, com ícone e texto em pt-BR (a cor nunca é a única pista). */
export function IdeaStatusBadge({ status }: { status: IdeaStatus }) {
  const style = STATUS_STYLE[status]
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.className}`}
    >
      <Icon icon={style.icon} className="text-sm" />
      {IDEA_STATUS_LABELS[status]}
    </span>
  )
}
