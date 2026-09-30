import { useRef, type ReactNode } from 'react'
import { Modal } from './Modal'
import { buttonPrimary, buttonSecondary } from './styles'

interface ConfirmDialogProps {
  title: string
  children?: ReactNode
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
  isSubmitting?: boolean
}

/** Confirmação simples (sem campos). O foco inicial fica em "Cancelar". */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  onConfirm,
  onCancel,
  isSubmitting = false,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  return (
    <Modal title={title} onClose={onCancel} initialFocusRef={cancelRef} closeDisabled={isSubmitting}>
      {children && <div className="text-sm text-ink">{children}</div>}
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button ref={cancelRef} type="button" className={buttonSecondary} onClick={onCancel} disabled={isSubmitting}>
          Cancelar
        </button>
        <button type="button" className={buttonPrimary} onClick={onConfirm} disabled={isSubmitting}>
          {isSubmitting ? 'Salvando…' : confirmLabel}
        </button>
      </div>
    </Modal>
  )
}
