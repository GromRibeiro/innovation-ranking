import { useId } from 'react'
import { AUDIT_ACTION_LABELS } from '../../lib/labels'
import type { AuditAction } from '../../services/adminApi'
import { buttonSecondary, inputClass, labelClass } from '../ui/styles'
import { EMPTY_AUDIT_FILTERS, type AuditFilterValues } from './auditFilters'

interface AuditLogFiltersProps {
  value: AuditFilterValues
  onChange: (value: AuditFilterValues) => void
  /** Erro de validação do período (ex.: início depois do fim). */
  error?: string | null
}

const ACTIONS = Object.keys(AUDIT_ACTION_LABELS) as AuditAction[]

/** Filtros da auditoria: ação e período (datas inclusivas). Controlado e puro. */
export function AuditLogFilters({ value, onChange, error }: AuditLogFiltersProps) {
  const baseId = useId()
  const errorId = `${baseId}-error`
  const isEmpty = value.action === '' && value.from === '' && value.to === ''

  return (
    <fieldset className="space-y-3 rounded-lg border border-line p-4">
      <legend className="px-1 text-sm font-semibold text-ink">Filtros</legend>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor={`${baseId}-action`} className={labelClass}>
            Ação
          </label>
          <select
            id={`${baseId}-action`}
            value={value.action}
            onChange={(event) => onChange({ ...value, action: event.target.value as AuditAction | '' })}
            className={`${inputClass} mt-1`}
          >
            <option value="">Todas as ações</option>
            {ACTIONS.map((action) => (
              <option key={action} value={action}>
                {AUDIT_ACTION_LABELS[action]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${baseId}-from`} className={labelClass}>
            De
          </label>
          <input
            id={`${baseId}-from`}
            type="date"
            value={value.from}
            onChange={(event) => onChange({ ...value, from: event.target.value })}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className={`${inputClass} mt-1`}
          />
        </div>
        <div>
          <label htmlFor={`${baseId}-to`} className={labelClass}>
            Até
          </label>
          <input
            id={`${baseId}-to`}
            type="date"
            value={value.to}
            onChange={(event) => onChange({ ...value, to: event.target.value })}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className={`${inputClass} mt-1`}
          />
        </div>
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button
        type="button"
        className={buttonSecondary}
        onClick={() => onChange(EMPTY_AUDIT_FILTERS)}
        disabled={isEmpty}
      >
        Limpar filtros
      </button>
    </fieldset>
  )
}
