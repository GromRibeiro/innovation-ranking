import type { AuditLog, ConfigurableEventType } from '../services/adminApi'
import type { IdeaStatus } from '../services/ideasApi'
import { formatPoints, formatSignedPoints } from './format'
import { AUDIT_TARGET_LABELS, IDEA_STATUS_LABELS, RULE_LABELS } from './labels'

function numberField(payload: Record<string, unknown>, key: string): number | null {
  const value = payload[key]
  return typeof value === 'number' ? value : null
}

function stringField(payload: Record<string, unknown>, key: string): string | null {
  const value = payload[key]
  return typeof value === 'string' ? value : null
}

/** "Usuário #5". */
export function describeAuditTarget(log: Pick<AuditLog, 'targetType' | 'targetId'>): string {
  return `${AUDIT_TARGET_LABELS[log.targetType]} #${log.targetId}`
}

/** Resumo legível do `payload` da auditoria (campos ausentes são omitidos). */
export function describeAuditPayload(log: Pick<AuditLog, 'action' | 'payload'>): string {
  const payload = log.payload ?? {}
  const points = numberField(payload, 'points')
  switch (log.action) {
    case 'SCORE_ADJUSTMENT': {
      const eventId = numberField(payload, 'scoreEventId')
      const parts = [points !== null ? `${formatSignedPoints(points)} pontos` : null]
      if (eventId !== null) parts.push(`evento #${eventId}`)
      return parts.filter(Boolean).join(' · ') || '—'
    }
    case 'SCORE_REVERSAL': {
      const reversed = numberField(payload, 'reversedEventId')
      const parts = [points !== null ? `${formatSignedPoints(points)} pontos` : null]
      if (reversed !== null) parts.push(`estorno do evento #${reversed}`)
      return parts.filter(Boolean).join(' · ') || '—'
    }
    case 'SCORING_RULE_UPDATE': {
      const eventType = stringField(payload, 'eventType') as ConfigurableEventType | null
      const previous = numberField(payload, 'previousPoints')
      const next = numberField(payload, 'newPoints')
      const name = eventType && RULE_LABELS[eventType] ? RULE_LABELS[eventType].name : 'Peso'
      if (previous === null || next === null) return name
      return `${name}: ${formatPoints(previous)} → ${formatPoints(next)} pontos`
    }
    case 'IDEA_STATUS_CHANGE': {
      const from = stringField(payload, 'from') as IdeaStatus | null
      const to = stringField(payload, 'to') as IdeaStatus | null
      if (from && to && IDEA_STATUS_LABELS[from] && IDEA_STATUS_LABELS[to]) {
        return `${IDEA_STATUS_LABELS[from]} → ${IDEA_STATUS_LABELS[to]}`
      }
      return '—'
    }
    default:
      return '—'
  }
}
