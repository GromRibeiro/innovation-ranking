import { Injectable } from '@nestjs/common';
import {
  BusinessRuleViolationError,
  InvalidIdeaTransitionError,
  ScoringConfigurationError,
} from '../common/errors/domain-errors';
import {
  AUTOMATIC_EVENT_TYPES,
  MAX_ADJUSTMENT_POINTS,
  MAX_RULE_POINTS,
  type AutomaticEventType,
  type IdeaLifecycleState,
  type IdeaStatus,
  type MonthKey,
  type ScoreEventType,
  type ScoringRuleSnapshot,
  type StatusChangePlan,
} from './scoring.types';

/** Ciclo de vida: SUBMITTED → APPROVED_FOR_EVALUATION → IMPLEMENTED; REJECTED a partir dos dois primeiros. */
const ALLOWED_TRANSITIONS: Readonly<Record<IdeaStatus, readonly IdeaStatus[]>> =
  {
    SUBMITTED: ['APPROVED_FOR_EVALUATION', 'REJECTED'],
    APPROVED_FOR_EVALUATION: ['IMPLEMENTED', 'REJECTED'],
    IMPLEMENTED: [],
    REJECTED: [],
  };

const EVENT_BY_STATUS: Readonly<Record<IdeaStatus, AutomaticEventType | null>> =
  {
    SUBMITTED: 'IDEA_SUBMITTED',
    APPROVED_FOR_EVALUATION: 'IDEA_APPROVED',
    IMPLEMENTED: 'IDEA_IMPLEMENTED',
    REJECTED: null,
  };

/**
 * Motor de pontuação — DOMÍNIO PURO.
 * Sem Prisma, sem HTTP, sem I/O: recebe dados e devolve resultados. O
 * `@Injectable()` existe só para permitir injeção; nenhum estado é mantido.
 */
@Injectable()
export class ScoringService {
  isAutomaticEventType(eventType: string): eventType is AutomaticEventType {
    return (AUTOMATIC_EVENT_TYPES as readonly string[]).includes(eventType);
  }

  /**
   * Pontos de um evento automático = peso vigente na regra configurada.
   * O valor devolvido é gravado como SNAPSHOT em score_events.points; mudar a
   * regra depois não altera eventos já calculados.
   */
  calculatePoints(
    eventType: AutomaticEventType,
    rules: readonly ScoringRuleSnapshot[],
  ): number {
    const rule = rules.find((r) => r.eventType === eventType);
    if (!rule) {
      throw new ScoringConfigurationError(
        `Regra de pontuação não configurada para ${eventType}.`,
        'SCORING_RULE_NOT_CONFIGURED',
        { eventType },
      );
    }
    if (!Number.isInteger(rule.points) || rule.points < 0) {
      throw new ScoringConfigurationError(
        `Regra de pontuação inválida para ${eventType}.`,
        'SCORING_RULE_INVALID',
        { eventType },
      );
    }
    return rule.points;
  }

  /**
   * Idempotência: dado o conjunto de eventos já gravados para a ideia,
   * devolve o evento automático do mesmo tipo, se existir. Quando existe, um
   * novo evento NÃO deve ser gerado (unicidade `(idea_id, event_type)`).
   */
  findExistingAutomaticEvent<T extends { eventType: string }>(
    eventType: AutomaticEventType,
    existingEvents: readonly T[],
  ): T | null {
    return existingEvents.find((e) => e.eventType === eventType) ?? null;
  }

  shouldRecordAutomaticEvent(
    eventType: AutomaticEventType,
    existingEvents: readonly { eventType: string }[],
  ): boolean {
    return this.findExistingAutomaticEvent(eventType, existingEvents) === null;
  }

  allowedTransitions(from: IdeaStatus): readonly IdeaStatus[] {
    return ALLOWED_TRANSITIONS[from];
  }

  canTransition(from: IdeaStatus, to: IdeaStatus): boolean {
    return ALLOWED_TRANSITIONS[from].includes(to);
  }

  /** Evento automático correspondente a um status (REJECTED não pontua). */
  eventForStatus(status: IdeaStatus): AutomaticEventType | null {
    return EVENT_BY_STATUS[status];
  }

  /**
   * Valida a transição e calcula o que muda na ideia e qual evento gerar.
   * `changedAt` nunca é anterior às datas já registradas, respeitando
   * ideas_dates_order_chk mesmo com relógios divergentes.
   *
   * @throws InvalidIdeaTransitionError quando a transição não é permitida.
   */
  planStatusChange(
    idea: IdeaLifecycleState,
    target: IdeaStatus,
    now: Date,
  ): StatusChangePlan {
    if (!this.canTransition(idea.status, target)) {
      throw new InvalidIdeaTransitionError(
        idea.status,
        target,
        this.allowedTransitions(idea.status),
      );
    }

    const changedAt = latestOf([now, idea.submittedAt, idea.approvedAt]);
    const dates: StatusChangePlan['dates'] = {};
    if (target === 'APPROVED_FOR_EVALUATION') dates.approvedAt = changedAt;
    if (target === 'IMPLEMENTED') dates.implementedAt = changedAt;
    if (target === 'REJECTED') dates.rejectedAt = changedAt;

    return {
      status: target,
      changedAt,
      dates,
      eventType: this.eventForStatus(target),
    };
  }

  /**
   * Data em que a ideia alcançou a etapa do evento, ou null se ainda não
   * alcançou. Usada para aceitar (ou não) um evento automático externo.
   */
  stageDateFor(
    eventType: AutomaticEventType,
    idea: IdeaLifecycleState,
  ): Date | null {
    switch (eventType) {
      case 'IDEA_SUBMITTED':
        return idea.submittedAt;
      case 'IDEA_APPROVED':
        return idea.approvedAt;
      case 'IDEA_IMPLEMENTED':
        return idea.implementedAt;
    }
  }

  /** Chave do agregado mensal: ano e mês (1-12) em UTC. */
  monthKeyUtc(date: Date): MonthKey {
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
  }

  /** Total de um conjunto de eventos do ledger (ajustes/estornos negativos inclusos). */
  calculateTotal(events: readonly { points: number }[]): number {
    return events.reduce((sum, e) => sum + e.points, 0);
  }

  /**
   * Pontos de um ajuste manual: inteiro diferente de zero (pode ser negativo),
   * com valor absoluto até MAX_ADJUSTMENT_POINTS.
   * @throws BusinessRuleViolationError quando zero, não inteiro ou fora do limite.
   */
  validateAdjustmentPoints(points: number): number {
    if (!Number.isInteger(points) || points === 0) {
      throw new BusinessRuleViolationError(
        'O ajuste deve ser um número inteiro diferente de zero.',
        'INVALID_ADJUSTMENT_POINTS',
      );
    }
    if (Math.abs(points) > MAX_ADJUSTMENT_POINTS) {
      throw new BusinessRuleViolationError(
        `O ajuste deve estar entre -${MAX_ADJUSTMENT_POINTS} e ${MAX_ADJUSTMENT_POINTS} pontos.`,
        'ADJUSTMENT_OUT_OF_RANGE',
        { min: -MAX_ADJUSTMENT_POINTS, max: MAX_ADJUSTMENT_POINTS },
      );
    }
    return points;
  }

  /**
   * Novo peso de uma regra: inteiro entre 0 e MAX_RULE_POINTS (0 desativa a
   * pontuação do evento). Vale apenas para eventos futuros (snapshot).
   * @throws BusinessRuleViolationError quando fora do intervalo ou não inteiro.
   */
  validateRulePoints(points: number): number {
    if (!Number.isInteger(points) || points < 0 || points > MAX_RULE_POINTS) {
      throw new BusinessRuleViolationError(
        `O peso deve ser um número inteiro entre 0 e ${MAX_RULE_POINTS}.`,
        'INVALID_RULE_POINTS',
        { min: 0, max: MAX_RULE_POINTS },
      );
    }
    return points;
  }

  /**
   * Estorno é total: points = -points do evento original. Estorno de estorno
   * não é permitido (para desfazer, use um MANUAL_ADJUSTMENT).
   * @throws BusinessRuleViolationError quando o original é um REVERSAL.
   */
  calculateReversalPoints(original: {
    eventType: ScoreEventType;
    points: number;
  }): number {
    if (original.eventType === 'REVERSAL') {
      throw new BusinessRuleViolationError(
        'Não é possível estornar um estorno.',
        'CANNOT_REVERSE_REVERSAL',
      );
    }
    // `0 - x` evita -0 quando o evento original vale 0.
    return 0 - original.points;
  }
}

function latestOf(dates: readonly (Date | null)[]): Date {
  return dates.reduce<Date>(
    (latest, d) => (d && d.getTime() > latest.getTime() ? d : latest),
    new Date(0),
  );
}
