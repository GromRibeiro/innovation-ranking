import { useId, type Ref } from 'react'
import { formatCharCount } from '../../lib/format'
import { JUSTIFICATION_MAX, trimmedLength, validateJustification } from '../../lib/validation'
import { inputBase } from '../ui/styles'

interface JustificationFieldProps {
  value: string
  onChange: (value: string) => void
  label?: string
  disabled?: boolean
  /** Destaca a mensagem como erro (ex.: depois de uma tentativa de envio). */
  showError?: boolean
  textareaRef?: Ref<HTMLTextAreaElement>
}

/**
 * Justificativa obrigatória das ações de admin: textarea + contador + regra
 * de 10 a 1000 caracteres (sem contar espaços nas pontas, como o backend).
 * Enquanto inválida, mostra quantos caracteres faltam; o formulário usa
 * `validateJustification` para desabilitar o envio.
 */
export function JustificationField({
  value,
  onChange,
  label = 'Justificativa',
  disabled = false,
  showError = false,
  textareaRef,
}: JustificationFieldProps) {
  const id = useId()
  const hintId = `${id}-hint`
  const counterId = `${id}-counter`
  const error = validateJustification(value)
  const length = trimmedLength(value)

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label} <span className="text-danger">*</span>
      </label>
      <textarea
        ref={textareaRef}
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        required
        rows={3}
        maxLength={JUSTIFICATION_MAX + 50}
        aria-invalid={showError && error !== null}
        aria-describedby={`${hintId} ${counterId}`}
        className={`${inputBase} mt-1 py-2 ${showError && error ? 'border-danger' : 'border-line'}`}
      />
      <div className="mt-1 flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-xs">
        <p id={hintId} className={error ? (showError ? 'text-danger' : 'text-ink-muted') : 'text-success'}>
          {error ?? 'Justificativa válida.'}
        </p>
        <p id={counterId} className="text-ink-muted">
          <span aria-hidden="true">{formatCharCount(length, JUSTIFICATION_MAX)}</span>
          <span className="sr-only">
            {length} de {JUSTIFICATION_MAX} caracteres
          </span>
        </p>
      </div>
    </div>
  )
}
