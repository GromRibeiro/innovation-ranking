import { Injectable, Logger } from '@nestjs/common';
import { scoreAuditEntry } from '../audit/audit-entries';
import { AuditLogsRepository } from '../audit/audit-logs.repository';
import type { AuthenticatedUser } from '../auth/auth.types';
import { Clock } from '../common/clock/clock';
import {
  BusinessRuleViolationError,
  ConflictError,
  ResourceNotFoundError,
} from '../common/errors/domain-errors';
import { EventsService } from '../events/events.service';
import { ScoreEventsRepository } from '../events/score-events.repository';
import { TransactionRunner } from '../prisma/transaction';
import { ScoringService } from '../scoring/scoring.service';
import { UsersRepository } from '../users/users.repository';
import { requireJustification, reversalOccurredAt } from './admin.domain';
import type {
  AdjustScoreCommand,
  AdjustmentResult,
  ReversalResult,
  RevertEventCommand,
} from './admin.types';

/**
 * Casos de uso de pontuação administrativa. Cada ação grava, na MESMA
 * transação: o evento no ledger, o incremento do agregado mensal e a entrada
 * em audit_logs (ator = admin autenticado).
 */
@Injectable()
export class AdminScoresService {
  private readonly logger = new Logger(AdminScoresService.name);

  constructor(
    private readonly transactions: TransactionRunner,
    private readonly events: EventsService,
    private readonly scoreEvents: ScoreEventsRepository,
    private readonly users: UsersRepository,
    private readonly audit: AuditLogsRepository,
    private readonly scoring: ScoringService,
    private readonly clock: Clock,
  ) {}

  /**
   * Ajuste manual (positivo ou negativo) → novo MANUAL_ADJUSTMENT.
   * @throws ResourceNotFoundError (404) usuário inexistente;
   *         BusinessRuleViolationError (422) pontos inválidos ou alvo ADMIN.
   */
  async adjust(
    command: AdjustScoreCommand,
    actor: AuthenticatedUser,
  ): Promise<AdjustmentResult> {
    const justification = requireJustification(command.justification);
    const points = this.scoring.validateAdjustmentPoints(command.points);
    const now = this.clock.now();

    const result = await this.transactions.run(async (tx) => {
      const user = await this.users.findProfile(command.userId, tx);
      if (!user) {
        throw new ResourceNotFoundError(
          'Usuário não encontrado.',
          'USER_NOT_FOUND',
          { userId: command.userId },
        );
      }
      if (user.role === 'ADMIN') {
        throw new BusinessRuleViolationError(
          'Administradores não participam do ranking e não recebem pontos.',
          'ADMIN_NOT_SCORABLE',
          { userId: user.id },
        );
      }
      const event = await this.events.recordManualEvent(tx, {
        userId: user.id,
        ideaId: null,
        eventType: 'MANUAL_ADJUSTMENT',
        points,
        occurredAt: now,
        justification,
        createdById: actor.id,
        reversedEventId: null,
      });
      const auditLog = await this.audit.create(
        tx,
        scoreAuditEntry(event, actor.id),
        now,
      );
      return { event, auditLogId: auditLog.id };
    });

    this.logger.log({
      event: 'admin.score_adjusted',
      actorId: actor.id,
      userId: result.event.userId,
      scoreEventId: result.event.id,
      points: result.event.points,
      auditLogId: result.auditLogId,
    });
    return result;
  }

  /**
   * Estorno total → novo REVERSAL com points = -original, no mês UTC atual.
   * Estorno duplo: checagem prévia (409) + UNIQUE reversed_event_id no banco
   * como garantia contra corrida (P2002 → 409 EVENT_ALREADY_REVERSED).
   * @throws ResourceNotFoundError (404), ConflictError (409),
   *         BusinessRuleViolationError (422) ao estornar um estorno.
   */
  async revert(
    command: RevertEventCommand,
    actor: AuthenticatedUser,
  ): Promise<ReversalResult> {
    const justification = requireJustification(command.justification);
    const now = this.clock.now();

    const result = await this.transactions.run(async (tx) => {
      const original = await this.scoreEvents.findEventWithReversal(
        command.eventId,
        tx,
      );
      if (!original) {
        throw new ResourceNotFoundError(
          'Evento de pontuação não encontrado.',
          'SCORE_EVENT_NOT_FOUND',
          { eventId: command.eventId },
        );
      }
      if (original.reversalEventId !== null) {
        throw new ConflictError(
          'Este evento já foi estornado.',
          'EVENT_ALREADY_REVERSED',
          {
            eventId: original.id,
            reversalEventId: original.reversalEventId,
          },
        );
      }
      const points = this.scoring.calculateReversalPoints(original);
      const event = await this.events.recordManualEvent(tx, {
        userId: original.userId,
        ideaId: original.ideaId,
        eventType: 'REVERSAL',
        points,
        occurredAt: reversalOccurredAt(now, original.occurredAt),
        justification,
        createdById: actor.id,
        reversedEventId: original.id,
      });
      const auditLog = await this.audit.create(
        tx,
        scoreAuditEntry(event, actor.id),
        now,
      );
      return {
        event,
        reversedEvent: {
          id: original.id,
          eventType: original.eventType,
          points: original.points,
          occurredAt: original.occurredAt,
        },
        auditLogId: auditLog.id,
      };
    });

    this.logger.log({
      event: 'admin.score_reverted',
      actorId: actor.id,
      userId: result.event.userId,
      scoreEventId: result.event.id,
      reversedEventId: result.reversedEvent.id,
      points: result.event.points,
      auditLogId: result.auditLogId,
    });
    return result;
  }
}
