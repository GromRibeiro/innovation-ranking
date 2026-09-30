import { useId, useRef, useState, type FormEvent } from 'react'
import { formatPoints, formatPointsLabel, formatSignedPoints } from '../../lib/format'
import {
  ADJUSTMENT_MAX,
  parseInteger,
  validateAdjustmentAmount,
  validateJustification,
} from '../../lib/validation'
import type { AdjustPointsInput } from '../../services/adminApi'
import { JustificationField } from '../forms/JustificationField'
import { Modal } from '../ui/Modal'
import { buttonPrimary, buttonSecondary, inputBase, labelClass } from '../ui/styles'

type Sign = 'add' | 'remove'

interface AdjustPointsModalProps {
  userName: string
  /** Total atual do usuário, para a prévia "de X para Y". */
  currentTotal?: number
  onSubmit: (input: AdjustPointsInput) => void
  onClose: () => void
  isSubmitting?: boolean
  /** Erro da última tentativa (mensagem já traduzida). */
  errorMessage?: string | null
}

const SIGN_OPTIONS: { value: Sign; label: string; symbol: string }[] = [
  { value: 'add', label: 'Adicionar', symbol: '+' },
  { value: 'remove', label: 'Remover', symbol: '−' },
]

/**
 * Ajuste manual de pontos: sinal (+/−) + valor positivo (1 a 10.000),
 * justificativa obrigatória (10+ caracteres) e prévia do efeito. O envio fica
 * desabilitado até tudo estar válido.
 */
export function AdjustPointsModal({
  userName,
  currentTotal,
  onSubmit,
  onClose,
  isSubmitting = false,
  errorMessage,
}: AdjustPointsModalProps) {
  const amountId = useId()
  const amountHintId = useId()
  const amountRef = useRef<HTMLInputElement>(null)
  const [sign, setSign] = useState<Sign>('add')
  const [amountText, setAmountText] = useState('')
  const [justification, setJustification] = useState('')
  const [amountTouched, setAmountTouched] = useState(false)

  const amountError = validateAdjustmentAmount(amountText)
  const justificationError = validateJustification(justification)
  const amount = amountError ? null : parseInteger(amountText)
  const points = amount === null ? null : sign === 'add' ? amount : -amount
  const canSubmit = points !== null && justificationError === null && !isSubmitting
  const showAmountError = amountError !== null && (amountTouched || amountText !== '')

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canSubmit || points === null) return
    onSubmit({ points, justification: justification.trim() })
  }

  return (
    <Modal
      title={`Ajustar pontos de ${userName}`}
      description="O ajuste gera um novo lançamento no extrato (nada é apagado) e entra no ranking do mês atual."
      onClose={onClose}
      initialFocusRef={amountRef}
      closeDisabled={isSubmitting}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <fieldset>
          <legend className={labelClass}>Operação</legend>
          <div className="mt-1 grid grid-cols-2 gap-1 rounded-lg border border-line bg-surface-muted p-1">
            {SIGN_OPTIONS.map((option) => (
              <label
                key={option.value}
                className={`flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-md px-2 text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary ${
                  sign === option.value ? 'bg-primary text-surface' : 'text-ink hover:bg-primary-soft'
                }`}
              >
                <input
                  type="radio"
                  name="adjust-sign"
                  value={option.value}
                  checked={sign === option.value}
                  onChange={() => setSign(option.value)}
                  disabled={isSubmitting}
                  className="sr-only"
                />
                <span aria-hidden="true">{option.symbol}</span> {option.label}
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor={amountId} className={labelClass}>
            Quantidade de pontos <span className="text-danger">*</span>
          </label>
          <input
            ref={amountRef}
            id={amountId}
            type="number"
            inputMode="numeric"
            min={1}
            max={ADJUSTMENT_MAX}
            step={1}
            value={amountText}
            onChange={(event) => setAmountText(event.target.value)}
            onBlur={() => setAmountTouched(true)}
            disabled={isSubmitting}
            required
            aria-invalid={showAmountError}
            aria-describedby={amountHintId}
            className={`${inputBase} mt-1 ${showAmountError ? 'border-danger' : 'border-line'}`}
          />
          <p id={amountHintId} className={`mt-1 text-xs ${showAmountError ? 'text-danger' : 'text-ink-muted'}`}>
            {showAmountError ? amountError : `Valor positivo de 1 a ${formatPoints(ADJUSTMENT_MAX)}; o sinal vem da operação.`}
          </p>
        </div>

        <JustificationField value={justification} onChange={setJustification} disabled={isSubmitting} />

        <section aria-label="Prévia do ajuste" className="rounded-md border border-line bg-surface-muted p-3 text-sm">
          <p className="font-semibold text-ink">Prévia</p>
          {points === null ? (
            <p className="text-ink-muted">Informe a quantidade de pontos para ver o efeito.</p>
          ) : (
            <>
              <p className="text-ink">
                Lançamento de <strong>{formatSignedPoints(points)} pontos</strong> para {userName}.
              </p>
              {currentTotal !== undefined && (
                <p className="text-ink-muted">
                  Total acumulado: {formatPointsLabel(currentTotal)} → {formatPointsLabel(currentTotal + points)}.
                </p>
              )}
            </>
          )}
        </section>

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
            {isSubmitting ? 'Salvando…' : 'Confirmar ajuste'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
