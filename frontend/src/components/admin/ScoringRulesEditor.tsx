import SaveRounded from '@mui/icons-material/SaveRounded'
import { useId, useState, type FormEvent } from 'react'
import { formatDateTime, formatPoints, formatPointsLabel } from '../../lib/format'
import { RULE_LABELS } from '../../lib/labels'
import { RULE_POINTS_MAX, parseInteger, validateJustification, validateRulePoints } from '../../lib/validation'
import type { ConfigurableEventType, ScoringRule, UpdateScoringRuleInput } from '../../services/adminApi'
import { JustificationField } from '../forms/JustificationField'
import { Icon } from '../ui/Icon'
import { buttonPrimary, inputBase, labelClass } from '../ui/styles'

interface ScoringRulesEditorProps {
  rules: ScoringRule[]
  /** Resolve em sucesso (a justificativa é limpa); rejeita em erro. */
  onSave: (eventType: ConfigurableEventType, input: UpdateScoringRuleInput) => Promise<unknown>
  /** Regra sendo salva no momento (desabilita o formulário dela). */
  savingEventType?: ConfigurableEventType | null
}

const RULE_ORDER: ConfigurableEventType[] = ['IDEA_SUBMITTED', 'IDEA_APPROVED', 'IDEA_IMPLEMENTED']

function RuleForm({
  rule,
  onSave,
  isSaving,
}: {
  rule: ScoringRule
  onSave: ScoringRulesEditorProps['onSave']
  isSaving: boolean
}) {
  const headingId = useId()
  const pointsId = useId()
  const pointsHintId = useId()
  const [pointsText, setPointsText] = useState(String(rule.points))
  const [justification, setJustification] = useState('')
  const labels = RULE_LABELS[rule.eventType]

  const pointsError = validateRulePoints(pointsText)
  const justificationError = validateJustification(justification)
  const points = pointsError ? null : parseInteger(pointsText)
  const unchanged = points === rule.points
  const canSubmit = points !== null && justificationError === null && !isSaving

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canSubmit || points === null) return
    try {
      await onSave(rule.eventType, { points, justification: justification.trim() })
      setJustification('')
    } catch {
      // O container exibe o erro; a justificativa fica para nova tentativa.
    }
  }

  return (
    <li>
      <form
        aria-labelledby={headingId}
        onSubmit={(event) => void handleSubmit(event)}
        noValidate
        className="space-y-4 rounded-lg border border-line bg-surface p-4"
      >
        <div>
          <h3 id={headingId} className="font-semibold text-ink">
            {labels.name}
          </h3>
          <p className="text-sm text-ink-muted">{labels.description}</p>
          <p className="mt-1 text-sm text-ink">
            Peso vigente: <strong>{formatPointsLabel(rule.points)}</strong>
          </p>
          <p className="text-xs text-ink-muted">
            {rule.updatedBy
              ? `Alterado em ${formatDateTime(rule.updatedAt)} por ${rule.updatedBy.name}`
              : 'Valor padrão (nunca alterado)'}
          </p>
        </div>

        <div>
          <label htmlFor={pointsId} className={labelClass}>
            Novo peso (pontos) <span className="text-danger">*</span>
          </label>
          <input
            id={pointsId}
            type="number"
            inputMode="numeric"
            min={0}
            max={RULE_POINTS_MAX}
            step={1}
            value={pointsText}
            onChange={(event) => setPointsText(event.target.value)}
            disabled={isSaving}
            required
            aria-invalid={pointsError !== null}
            aria-describedby={pointsHintId}
            className={`${inputBase} mt-1 sm:w-48 ${pointsError ? 'border-danger' : 'border-line'}`}
          />
          <p id={pointsHintId} className={`mt-1 text-xs ${pointsError ? 'text-danger' : 'text-ink-muted'}`}>
            {pointsError ??
              (unchanged
                ? 'Igual ao peso vigente: nada será alterado.'
                : `De 0 a ${formatPoints(RULE_POINTS_MAX)}. Zero desativa a pontuação deste evento.`)}
          </p>
        </div>

        <JustificationField value={justification} onChange={setJustification} disabled={isSaving} />

        <button type="submit" className={`${buttonPrimary} w-full sm:w-auto`} disabled={!canSubmit}>
          <Icon icon={SaveRounded} className="text-lg" />
          {isSaving ? 'Salvando…' : 'Salvar peso'}
        </button>
      </form>
    </li>
  )
}

/**
 * Edição dos pesos, uma regra por formulário (cada alteração tem a sua
 * justificativa e a sua linha de auditoria). Avisa que a mudança vale só
 * para eventos futuros.
 */
export function ScoringRulesEditor({ rules, onSave, savingEventType = null }: ScoringRulesEditorProps) {
  const ordered = [...rules].sort(
    (a, b) => RULE_ORDER.indexOf(a.eventType) - RULE_ORDER.indexOf(b.eventType),
  )
  return (
    <div className="space-y-4">
      <p
        role="note"
        className="rounded-md border-l-4 border-warning bg-warning-soft px-4 py-3 text-sm text-ink"
      >
        <strong>Atenção:</strong> o novo peso vale apenas para eventos futuros. Pontos já lançados não são
        recalculados (cada evento guarda o peso vigente no momento em que ocorreu).
      </p>
      <ul className="grid gap-4 lg:grid-cols-3">
        {ordered.map((rule) => (
          <RuleForm
            key={`${rule.eventType}-${rule.updatedAt}`}
            rule={rule}
            onSave={onSave}
            isSaving={savingEventType === rule.eventType}
          />
        ))}
      </ul>
    </div>
  )
}
