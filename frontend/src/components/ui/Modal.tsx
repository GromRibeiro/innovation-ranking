import { Description, Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react'
import CloseRounded from '@mui/icons-material/CloseRounded'
import type { ReactNode, RefObject } from 'react'
import { Icon } from './Icon'

interface ModalProps {
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
  /** Elemento que recebe o foco ao abrir (padrão: primeiro elemento focável do diálogo). */
  initialFocusRef?: RefObject<HTMLElement | null>
  /** Bloqueia fechar por Esc/fundo/botão "Fechar" (ex.: enquanto salva). */
  closeDisabled?: boolean
}

/**
 * Diálogo modal sobre o `Dialog` do Headless UI: `role="dialog"` + `aria-modal`,
 * título/descrição ligados automaticamente, foco inicial, foco preso no painel,
 * Esc e clique fora fecham, o resto da página fica inerte e, ao fechar, o foco
 * volta ao elemento que abriu o modal. Renderizado apenas enquanto aberto (o
 * pai controla a montagem). Mobile: folha presa à base; `sm+`: centralizado.
 */
export function Modal({
  title,
  description,
  onClose,
  children,
  initialFocusRef,
  closeDisabled = false,
}: ModalProps) {
  const requestClose = () => {
    if (!closeDisabled) onClose()
  }

  return (
    <Dialog open onClose={requestClose} initialFocus={initialFocusRef} className="relative z-40">
      <DialogBackdrop
        transition
        className="fixed inset-0 bg-ink/50 transition-opacity duration-200 ease-out data-closed:opacity-0 motion-reduce:transition-none"
      />
      <div className="fixed inset-0 flex items-end justify-center p-0 sm:items-center sm:p-4">
        <DialogPanel
          transition
          className="relative max-h-[90vh] w-full overflow-y-auto rounded-t-xl bg-surface p-4 shadow-xl transition duration-200 ease-out focus:outline-none data-closed:translate-y-4 data-closed:opacity-0 motion-reduce:transition-none sm:max-w-lg sm:rounded-xl sm:p-6"
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <DialogTitle className="text-lg font-bold break-words text-ink">{title}</DialogTitle>
              {description && <Description className="mt-1 text-sm text-ink-muted">{description}</Description>}
            </div>
            <button
              type="button"
              onClick={requestClose}
              disabled={closeDisabled}
              aria-label="Fechar"
              className="-m-2 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
            >
              <Icon icon={CloseRounded} className="text-2xl" />
            </button>
          </div>
          {children}
        </DialogPanel>
      </div>
    </Dialog>
  )
}
