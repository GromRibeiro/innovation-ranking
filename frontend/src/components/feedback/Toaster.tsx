import { Transition } from '@headlessui/react'
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded'
import CloseRounded from '@mui/icons-material/CloseRounded'
import ErrorRounded from '@mui/icons-material/ErrorRounded'
import InfoRounded from '@mui/icons-material/InfoRounded'
import type { SvgIconComponent } from '@mui/icons-material'
import { Icon } from '../ui/Icon'
import type { Toast } from './toastContext'

interface ToasterProps {
  toasts: Toast[]
  /** Pede o fechamento (inicia a animação de saída). */
  onDismiss: (id: number) => void
  /** Chamado quando a animação de saída termina: o aviso pode sair da lista. */
  onRemoved: (id: number) => void
}

const VARIANTS: Record<Toast['variant'], { title: string; className: string; icon: SvgIconComponent; iconClass: string }> = {
  success: { title: 'Sucesso', className: 'border-success bg-success-soft', icon: CheckCircleRounded, iconClass: 'text-success' },
  info: { title: 'Aviso', className: 'border-primary bg-primary-soft', icon: InfoRounded, iconClass: 'text-primary' },
  error: { title: 'Erro', className: 'border-danger bg-danger-soft', icon: ErrorRounded, iconClass: 'text-danger' },
}

/**
 * Pilha de avisos. Sucesso/aviso usam `role="status"` (leitor de tela anuncia
 * sem interromper); erro usa `role="alert"`. Fica no topo: largura total no
 * mobile, canto superior direito a partir de `sm`. Entrada e saída com
 * `Transition` do Headless UI (fade + deslize); sem animação quando o sistema
 * pede movimento reduzido (`motion-reduce`).
 */
export function Toaster({ toasts, onDismiss, onRemoved }: ToasterProps) {
  return (
    <section
      aria-label="Notificações"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 flex flex-col items-stretch gap-2 p-4 sm:inset-x-auto sm:right-0 sm:w-96"
    >
      {toasts.map((toast) => {
        const variant = VARIANTS[toast.variant]
        return (
          <Transition key={toast.id} show={toast.open} appear afterLeave={() => onRemoved(toast.id)}>
            <div
              role={toast.variant === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex items-start gap-3 rounded-lg border-l-4 px-4 py-3 text-sm text-ink shadow-lg transition duration-200 ease-out data-closed:-translate-y-2 data-closed:opacity-0 motion-reduce:transition-none sm:data-closed:translate-x-4 sm:data-closed:translate-y-0 ${variant.className}`}
            >
              <Icon icon={variant.icon} className={`mt-px text-xl ${variant.iconClass}`} />
              <p className="min-w-0 flex-1 break-words">
                <span className="font-semibold">{variant.title}: </span>
                {toast.message}
              </p>
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                aria-label="Fechar aviso"
                className="-m-2 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Icon icon={CloseRounded} className="text-xl" />
              </button>
            </div>
          </Transition>
        )
      })}
    </section>
  )
}
