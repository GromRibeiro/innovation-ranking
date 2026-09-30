import type { AuditAction, AuditTargetType, ConfigurableEventType } from '../services/adminApi'
import type { IdeaCategory, IdeaStatus } from '../services/ideasApi'
import type { ScoreEventType } from '../services/usersApi'

/** Rótulos em pt-BR dos enums da API. */

export const IDEA_STATUS_LABELS: Record<IdeaStatus, string> = {
  SUBMITTED: 'Enviada',
  APPROVED_FOR_EVALUATION: 'Aprovada para avaliação',
  IMPLEMENTED: 'Implementada',
  REJECTED: 'Rejeitada',
}

export const IDEA_CATEGORY_LABELS: Record<IdeaCategory, string> = {
  PROCESS: 'Processo',
  PRODUCT: 'Produto',
  COST: 'Custo',
  SUSTAINABILITY: 'Sustentabilidade',
  OTHER: 'Outro',
}

/** Rótulo de ideias ainda sem categoria (pendentes ou com falha na classificação). */
export const UNCATEGORIZED_LABEL = 'Sem categoria'

export function getCategoryLabel(category: IdeaCategory | null): string {
  return category === null ? UNCATEGORIZED_LABEL : IDEA_CATEGORY_LABELS[category]
}

export const EVENT_TYPE_LABELS: Record<ScoreEventType, string> = {
  IDEA_SUBMITTED: 'Ideia enviada',
  IDEA_APPROVED: 'Ideia aprovada para avaliação',
  IDEA_IMPLEMENTED: 'Ideia implementada',
  MANUAL_ADJUSTMENT: 'Ajuste manual',
  REVERSAL: 'Estorno',
}

/** Rótulos curtos dos tipos de evento (eixos e legendas de gráficos). */
export const EVENT_TYPE_SHORT_LABELS: Record<ScoreEventType, string> = {
  IDEA_SUBMITTED: 'Envio',
  IDEA_APPROVED: 'Aprovação',
  IDEA_IMPLEMENTED: 'Implementação',
  MANUAL_ADJUSTMENT: 'Ajuste manual',
  REVERSAL: 'Estorno',
}

export const RULE_LABELS: Record<ConfigurableEventType, { name: string; description: string }> = {
  IDEA_SUBMITTED: {
    name: 'Envio de ideia',
    description: 'Pontos concedidos quando o colaborador envia uma ideia.',
  },
  IDEA_APPROVED: {
    name: 'Ideia aprovada para avaliação',
    description: 'Pontos concedidos quando a ideia é aprovada para avaliação.',
  },
  IDEA_IMPLEMENTED: {
    name: 'Projeto executado',
    description: 'Pontos concedidos quando a ideia é implementada.',
  },
}

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  SCORE_ADJUSTMENT: 'Ajuste de pontos',
  SCORE_REVERSAL: 'Estorno de pontos',
  SCORING_RULE_UPDATE: 'Alteração de peso',
  IDEA_STATUS_CHANGE: 'Mudança de status de ideia',
}

export const AUDIT_TARGET_LABELS: Record<AuditTargetType, string> = {
  USER: 'Usuário',
  IDEA: 'Ideia',
  SCORE_EVENT: 'Evento de pontuação',
  SCORING_RULE: 'Regra de pontuação',
}

/**
 * Texto do botão que simula cada transição. Quais transições aparecem vem de
 * `MyIdea.allowedTransitions` (regra calculada no servidor).
 */
export const TRANSITION_ACTION_LABELS: Partial<Record<IdeaStatus, string>> = {
  APPROVED_FOR_EVALUATION: 'Simular aprovação',
  IMPLEMENTED: 'Simular implementação',
  REJECTED: 'Simular rejeição',
}
