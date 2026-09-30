import { useId, useRef, useState, type FormEvent } from 'react'
import { formatCharCount } from '../../lib/format'
import {
  IDEA_DESCRIPTION_MAX,
  IDEA_TITLE_MAX,
  trimmedLength,
  validateIdeaDescription,
  validateIdeaTitle,
} from '../../lib/validation'
import type { CreateIdeaInput } from '../../services/ideasApi'
import { buttonPrimary, inputBase, labelClass } from '../ui/styles'

interface IdeaFormProps {
  /** Resolve em sucesso (o formulário é limpo); rejeita em erro (os campos são mantidos). */
  onSubmit: (input: CreateIdeaInput) => Promise<unknown>
  isSubmitting?: boolean
}

interface FieldProps {
  id: string
  label: string
  value: string
  max: number
  error: string | null
  showError: boolean
}

function FieldFooter({ id, value, max, error, showError }: Omit<FieldProps, 'label'>) {
  const length = trimmedLength(value)
  return (
    <div className="mt-1 flex flex-wrap justify-between gap-x-3 text-xs">
      <p id={`${id}-error`} className="text-danger">
        {showError && error ? error : ''}
      </p>
      <p id={`${id}-counter`} className="text-ink-muted">
        <span aria-hidden="true">{formatCharCount(length, max)}</span>
        <span className="sr-only">
          {length} de {max} caracteres
        </span>
      </p>
    </div>
  )
}

/**
 * Envio de ideia: título (3–200) e descrição (10–5000), com contadores e as
 * mesmas regras do backend (trim). Erros aparecem ao sair do campo ou ao
 * tentar enviar; o foco vai para o primeiro campo inválido.
 */
export function IdeaForm({ onSubmit, isSubmitting = false }: IdeaFormProps) {
  const titleId = useId()
  const descriptionId = useId()
  const titleRef = useRef<HTMLInputElement>(null)
  const descriptionRef = useRef<HTMLTextAreaElement>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [touched, setTouched] = useState({ title: false, description: false })

  const titleError = validateIdeaTitle(title)
  const descriptionError = validateIdeaDescription(description)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setTouched({ title: true, description: true })
    if (titleError) return titleRef.current?.focus()
    if (descriptionError) return descriptionRef.current?.focus()
    try {
      await onSubmit({ title, description })
      setTitle('')
      setDescription('')
      setTouched({ title: false, description: false })
    } catch {
      // O container exibe o erro; os campos ficam preenchidos para nova tentativa.
    }
  }

  const showTitleError = touched.title && titleError !== null
  const showDescriptionError = touched.description && descriptionError !== null

  return (
    <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-4">
      <div>
        <label htmlFor={titleId} className={labelClass}>
          Título <span className="text-danger">*</span>
        </label>
        <input
          ref={titleRef}
          id={titleId}
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={() => setTouched((current) => ({ ...current, title: true }))}
          disabled={isSubmitting}
          required
          maxLength={IDEA_TITLE_MAX + 20}
          aria-invalid={showTitleError}
          aria-describedby={`${titleId}-error ${titleId}-counter`}
          className={`${inputBase} mt-1 ${showTitleError ? 'border-danger' : 'border-line'}`}
        />
        <FieldFooter id={titleId} value={title} max={IDEA_TITLE_MAX} error={titleError} showError={showTitleError} />
      </div>

      <div>
        <label htmlFor={descriptionId} className={labelClass}>
          Descrição <span className="text-danger">*</span>
        </label>
        <textarea
          ref={descriptionRef}
          id={descriptionId}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          onBlur={() => setTouched((current) => ({ ...current, description: true }))}
          disabled={isSubmitting}
          required
          rows={5}
          maxLength={IDEA_DESCRIPTION_MAX + 50}
          aria-invalid={showDescriptionError}
          aria-describedby={`${descriptionId}-error ${descriptionId}-counter`}
          className={`${inputBase} mt-1 py-2 ${showDescriptionError ? 'border-danger' : 'border-line'}`}
        />
        <FieldFooter
          id={descriptionId}
          value={description}
          max={IDEA_DESCRIPTION_MAX}
          error={descriptionError}
          showError={showDescriptionError}
        />
      </div>

      <button type="submit" className={`${buttonPrimary} w-full sm:w-auto`} disabled={isSubmitting}>
        {isSubmitting ? 'Enviando…' : 'Enviar ideia'}
      </button>
    </form>
  )
}
