import type { AuditEntry } from './audit.types';

/**
 * Montagem pura das entradas de auditoria (mesmo formato de
 * prisma/lib/record-score-event.ts → scoreAuditEntry, usado pelo seed).
 */

interface ScoreEventForAudit {
  id: number;
  userId: number;
  eventType: string;
  points: number;
  occurredAt: Date;
  justification: string | null;
  reversedEventId: number | null;
}

/** Ajuste (SCORE_ADJUSTMENT) ou estorno (SCORE_REVERSAL); alvo = usuário pontuado. */
export function scoreAuditEntry(
  event: ScoreEventForAudit,
  actorId: number,
): AuditEntry {
  const isReversal = event.eventType === 'REVERSAL';
  return {
    actorId,
    action: isReversal ? 'SCORE_REVERSAL' : 'SCORE_ADJUSTMENT',
    targetType: 'USER',
    targetId: event.userId,
    justification: event.justification ?? '',
    payload: {
      scoreEventId: event.id,
      eventType: event.eventType,
      points: event.points,
      occurredAt: event.occurredAt.toISOString(),
      ...(event.reversedEventId !== null
        ? { reversedEventId: event.reversedEventId }
        : {}),
    },
  };
}

/** Alteração de peso; guarda o valor anterior e o novo. */
export function scoringRuleAuditEntry(input: {
  ruleId: number;
  eventType: string;
  previousPoints: number;
  newPoints: number;
  actorId: number;
  justification: string;
}): AuditEntry {
  return {
    actorId: input.actorId,
    action: 'SCORING_RULE_UPDATE',
    targetType: 'SCORING_RULE',
    targetId: input.ruleId,
    justification: input.justification,
    payload: {
      eventType: input.eventType,
      previousPoints: input.previousPoints,
      newPoints: input.newPoints,
    },
  };
}

/**
 * Mudança de status de ideia feita por ADMIN (avaliação). O alvo é a ideia;
 * o payload liga a ação ao autor pontuado e ao evento gerado (null quando a
 * transição não pontua, ex.: REJECTED).
 */
export function ideaStatusChangeAuditEntry(input: {
  ideaId: number;
  from: string;
  to: string;
  authorId: number;
  scoreEventId: number | null;
  actorId: number;
  justification: string;
}): AuditEntry {
  return {
    actorId: input.actorId,
    action: 'IDEA_STATUS_CHANGE',
    targetType: 'IDEA',
    targetId: input.ideaId,
    justification: input.justification,
    payload: {
      from: input.from,
      to: input.to,
      authorId: input.authorId,
      scoreEventId: input.scoreEventId,
    },
  };
}
