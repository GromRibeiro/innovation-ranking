import { useRef, useState, type FormEvent } from 'react'
import { formatDateTime, formatSignedPoints } from '../../lib/format'
import { EVENT_TYPE_LABELS } from '../../lib/labels'
import { validateJustification } from '../../lib/validation'
import type { HistoryEvent } from '../../services/usersApi'
import { JustificationField } from '../forms/JustificationField'
import { Modal } from '../ui/Modal'
import { buttonPrimary, buttonSecondary } from '../ui/styles'

interface RevertEventDialogProps {
  event: HistoryEvent
  userName: string
  onConfirm: (justification: string) => void
  onClose: () => void
  isSubmitting?: boolean
  errorMessage?: string | null
}

/**
 * Confirmação de estorno com justificativa obrigatória. Explica o efeito:
 * um novo lançamento com o valor inverso no mês atual (o original não muda).
 */
export function RevertEventDialog({
  event,
  userName,
  onConfirm,
  onClose,
  isSubmitting = false,
  errorMessage,
}: RevertEventDialogProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [justification, setJustification] = useState('')
  const canSubmit = validateJustification(justification) === null && !isSubmitting

  const handleSubmit = (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault()
    if (canSubmit) onConfirm(justification.trim())
  }

  return (
    <Modal
      title={`Estornar evento #${event.id}`}
      onClose={onClose}
      initialFocusRef={textareaRef}
      closeDisabled={isSubmitting}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-md border border-line bg-surface-muted p-3 text-sm">
          <dt className="text-ink-muted">Colaborador</dt>
          <dd className="break-words text-ink">{userName}</dd>
          <dt className="text-ink-muted">Evento</dt>
          <dd className="text-ink">{EVENT_TYPE_LABELS[event.eventType]}</dd>
          {event.ideaTitle && (
            <>
              <dt className="text-ink-muted">Ideia</dt>
              <dd className="break-words text-ink">{event.ideaTitle}</dd>
            </>
          )}
          <dt className="text-ink-muted">Data</dt>
          <dd className="text-ink">{formatDateTime(event.occurredAt)}</dd>
          <dt className="text-ink-muted">Pontos</dt>
          <dd className="font-semibold text-ink">{formatSignedPoints(event.points)}</dd>
        </dl>
        <p className="text-sm text-ink">
          Será lançado um estorno de <strong>{formatSignedPoints(-event.points)} pontos</strong> no mês atual. O
          evento original continua no extrato, marcado como estornado. Esta ação não pode ser desfeita (para
          corrigir, use um ajuste manual).
        </p>

        <JustificationField
          value={justification}
          onChange={setJustification}
          disabled={isSubmitting}
          textareaRef={textareaRef}
        />

        {errorMessage && (
          <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
            {errorMessage}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className={buttonSecondary} onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </button>
          <button type="submit" className={buttonPrimary} disabled={!canSubmit}>
            {isSubmitting ? 'Salvando…' : 'Confirmar estorno'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
