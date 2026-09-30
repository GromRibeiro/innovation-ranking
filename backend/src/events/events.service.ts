import { Injectable, Logger } from '@nestjs/common';
import { Clock } from '../common/clock/clock';
import {
  BusinessRuleViolationError,
  ResourceNotFoundError,
} from '../common/errors/domain-errors';
import {
  TransactionRunner,
  type TransactionContext,
} from '../prisma/transaction';
import { ScoringRulesRepository } from '../scoring/scoring-rules.repository';
import { ScoringService } from '../scoring/scoring.service';
import type { AutomaticEventType } from '../scoring/scoring.types';
import type {
  RecordAutomaticEventInput,
  RecordEventOutcome,
  RecordManualEventInput,
  ScoreEventDetails,
} from './events.types';
import { ScoreEventsRepository } from './score-events.repository';

export interface RegisterEventCommand {
  ideaId: number;
  eventType: AutomaticEventType;
  occurredAt?: Date;
}

/**
 * Casos de uso do ledger de eventos automáticos.
 * Ajustes (MANUAL_ADJUSTMENT) e estornos (REVERSAL) ficam no módulo admin,
 * que exige justificativa e auditoria.
 */
@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(
    private readonly transactions: TransactionRunner,
    private readonly events: ScoreEventsRepository,
    private readonly rules: ScoringRulesRepository,
    private readonly scoring: ScoringService,
    private readonly clock: Clock,
  ) {}

  /**
   * Endpoint simulado: registra a ação de um usuário que gera pontos. O
   * usuário pontuado é sempre o autor da ideia, e a ideia precisa já ter
   * alcançado a etapa do evento (ex.: IDEA_IMPLEMENTED exige ideia implementada).
   * `occurredAt` (opcional) fica entre a data da etapa (submittedAt /
   * approvedAt / implementedAt) e agora: futuro → 422 EVENT_IN_FUTURE; antes
   * da etapa → 422 EVENT_BEFORE_STAGE.
   * Idempotente: repetir `(ideaId, eventType)` devolve o evento existente.
   */
  async register(command: RegisterEventCommand): Promise<RecordEventOutcome> {
    const now = this.clock.now();
    if (command.occurredAt && command.occurredAt.getTime() > now.getTime()) {
      throw new BusinessRuleViolationError(
        'A data do evento (occurredAt) não pode estar no futuro.',
        'EVENT_IN_FUTURE',
      );
    }

    const outcome = await this.transactions.run(async (tx) => {
      const idea = await this.events.findIdeaForEvent(command.ideaId, tx);
      if (!idea) {
        throw new ResourceNotFoundError(
          'Ideia não encontrada.',
          'IDEA_NOT_FOUND',
          { ideaId: command.ideaId },
        );
      }
      const stageDate = this.scoring.stageDateFor(command.eventType, idea);
      if (!stageDate) {
        throw new BusinessRuleViolationError(
          'A ideia ainda não alcançou a etapa correspondente a este evento.',
          'EVENT_NOT_APPLICABLE',
          {
            ideaId: idea.id,
            status: idea.status,
            eventType: command.eventType,
          },
        );
      }
      if (
        command.occurredAt &&
        command.occurredAt.getTime() < stageDate.getTime()
      ) {
        throw new BusinessRuleViolationError(
          'A data do evento (occurredAt) não pode ser anterior à data da etapa correspondente da ideia.',
          'EVENT_BEFORE_STAGE',
          {
            ideaId: idea.id,
            eventType: command.eventType,
            stageDate: stageDate.toISOString(),
          },
        );
      }
      return this.recordAutomaticEvent(tx, {
        userId: idea.authorId,
        ideaId: idea.id,
        eventType: command.eventType,
        occurredAt: command.occurredAt ?? stageDate,
      });
    });

    this.logOutcome(outcome, 'events_endpoint');
    return outcome;
  }

  /**
   * Grava um evento automático + agregado mensal DENTRO da transação `tx`
   * recebida (quem chama a delimita). `points` = snapshot do peso vigente.
   * Se o evento já existir, nada é gravado e o existente é devolvido.
   */
  async recordAutomaticEvent(
    tx: TransactionContext,
    input: RecordAutomaticEventInput,
  ): Promise<RecordEventOutcome> {
    const existingEvents = await this.events.findAutomaticEventsByIdea(
      input.ideaId,
      tx,
    );
    const existing = this.scoring.findExistingAutomaticEvent(
      input.eventType,
      existingEvents,
    );
    if (existing) {
      return { created: false, event: existing };
    }

    const rules = await this.rules.findAll(tx);
    const points = this.scoring.calculatePoints(input.eventType, rules);
    const recordedAt = this.clock.now();

    const inserted = await this.events.insertAutomaticEventIfAbsent(tx, {
      ...input,
      points,
      recordedAt,
    });
    if (!inserted) {
      // Corrida: outra transação gravou o mesmo (ideaId, eventType) entre a
      // leitura e o INSERT. Devolve o evento vencedor, sem somar pontos.
      const [winner] = (
        await this.events.findAutomaticEventsByIdea(input.ideaId, tx)
      ).filter((e) => e.eventType === input.eventType);
      if (!winner) {
        throw new Error(
          `Evento ${input.eventType} da ideia ${input.ideaId} não gravado e não encontrado.`,
        );
      }
      return { created: false, event: winner };
    }

    const { year, month } = this.scoring.monthKeyUtc(inserted.occurredAt);
    await this.events.incrementMonthlyScore(tx, {
      userId: inserted.userId,
      year,
      month,
      points: inserted.points,
      recordedAt,
    });
    return { created: true, event: inserted };
  }

  /**
   * Grava um evento manual (ajuste/estorno) + agregado mensal DENTRO da
   * transação `tx`. Validações de negócio (justificativa, limites, estorno
   * duplo) e a auditoria ficam com o caso de uso de admin que delimita a
   * transação.
   */
  async recordManualEvent(
    tx: TransactionContext,
    input: RecordManualEventInput,
  ): Promise<ScoreEventDetails> {
    const recordedAt = this.clock.now();
    const event = await this.events.insertManualEvent(tx, {
      ...input,
      recordedAt,
    });
    const { year, month } = this.scoring.monthKeyUtc(event.occurredAt);
    await this.events.incrementMonthlyScore(tx, {
      userId: event.userId,
      year,
      month,
      points: event.points,
      recordedAt,
    });
    return event;
  }

  /** Log estruturado do resultado (somente ids; nenhum dado pessoal). */
  logOutcome(outcome: RecordEventOutcome, source: string): void {
    const { event } = outcome;
    this.logger.log({
      event: outcome.created
        ? 'score_event.recorded'
        : 'score_event.duplicate_ignored',
      source,
      scoreEventId: event.id,
      ideaId: event.ideaId,
      userId: event.userId,
      eventType: event.eventType,
      points: event.points,
    });
  }
}
