import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { TransactionContext } from '../prisma/transaction';
import { AUTOMATIC_EVENT_TYPES } from '../scoring/scoring.types';
import type {
  IdeaForEvent,
  MonthlyScoreIncrement,
  NewAutomaticEvent,
  NewManualEvent,
  ScoreEventDetails,
  ScoreEventRecord,
  ScoreEventWithReversal,
} from './events.types';

const EVENT_SELECT = {
  id: true,
  userId: true,
  ideaId: true,
  eventType: true,
  points: true,
  occurredAt: true,
  createdAt: true,
} as const;

const EVENT_DETAILS_SELECT = {
  ...EVENT_SELECT,
  justification: true,
  createdById: true,
  reversedEventId: true,
} as const;

interface ScoreEventRow {
  id: number;
  user_id: number;
  idea_id: number | null;
  event_type: ScoreEventRecord['eventType'];
  points: number;
  occurred_at: Date;
  created_at: Date;
}

/**
 * Ledger de pontuação (score_events) + agregado mensal (user_monthly_scores).
 * Replica o padrão canônico de `prisma/lib/record-score-event.ts`:
 * INSERT do evento + upsert incremental do agregado, na MESMA transação.
 * Nunca emite UPDATE/DELETE em score_events.
 */
@Injectable()
export class ScoreEventsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findIdeaForEvent(
    ideaId: number,
    tx: TransactionContext = this.prisma,
  ): Promise<IdeaForEvent | null> {
    return tx.idea.findUnique({
      where: { id: ideaId },
      select: {
        id: true,
        authorId: true,
        status: true,
        submittedAt: true,
        approvedAt: true,
        implementedAt: true,
        rejectedAt: true,
      },
    });
  }

  /** Eventos automáticos já gravados para a ideia (no máximo 3). */
  findAutomaticEventsByIdea(
    ideaId: number,
    tx: TransactionContext = this.prisma,
  ): Promise<ScoreEventRecord[]> {
    return tx.scoreEvent.findMany({
      where: { ideaId, eventType: { in: [...AUTOMATIC_EVENT_TYPES] } },
      select: EVENT_SELECT,
      orderBy: { id: 'asc' },
    });
  }

  /**
   * INSERT idempotente de evento automático. `ON CONFLICT ... DO NOTHING` sobre
   * o índice único parcial score_events_idea_id_event_type_auto_key: numa
   * corrida entre duas requisições, a segunda não aborta a transação (como
   * aconteceria com um P2002) e simplesmente devolve null.
   */
  async insertAutomaticEventIfAbsent(
    tx: TransactionContext,
    input: NewAutomaticEvent,
  ): Promise<ScoreEventRecord | null> {
    const rows = await tx.$queryRaw<ScoreEventRow[]>`
      INSERT INTO "score_events" ("user_id", "idea_id", "event_type", "points", "occurred_at", "created_at")
      VALUES (${input.userId}, ${input.ideaId}, ${input.eventType}::"ScoreEventType", ${input.points}, ${input.occurredAt}, ${input.recordedAt})
      ON CONFLICT ("idea_id", "event_type")
        WHERE "event_type" IN ('IDEA_SUBMITTED', 'IDEA_APPROVED', 'IDEA_IMPLEMENTED')
      DO NOTHING
      RETURNING "id", "user_id", "idea_id", "event_type", "points", "occurred_at", "created_at"`;
    const row = rows[0];
    return row ? toRecord(row) : null;
  }

  /** Evento por id, com o REVERSAL que o estornou (se houver). */
  async findEventWithReversal(
    id: number,
    tx: TransactionContext = this.prisma,
  ): Promise<ScoreEventWithReversal | null> {
    const row = await tx.scoreEvent.findUnique({
      where: { id },
      select: { ...EVENT_DETAILS_SELECT, reversal: { select: { id: true } } },
    });
    if (!row) return null;
    const { reversal, ...event } = row;
    return { ...event, reversalEventId: reversal?.id ?? null };
  }

  /**
   * INSERT de evento manual (MANUAL_ADJUSTMENT / REVERSAL). Um estorno duplo
   * concorrente viola score_events_reversed_event_id_key (P2002 → 409) e a
   * transação inteira é revertida.
   */
  insertManualEvent(
    tx: TransactionContext,
    input: NewManualEvent,
  ): Promise<ScoreEventDetails> {
    return tx.scoreEvent.create({
      data: {
        userId: input.userId,
        ideaId: input.ideaId,
        eventType: input.eventType,
        points: input.points,
        occurredAt: input.occurredAt,
        justification: input.justification,
        createdById: input.createdById,
        reversedEventId: input.reversedEventId,
        createdAt: input.recordedAt,
      },
      select: EVENT_DETAILS_SELECT,
    });
  }

  /**
   * Upsert incremental e atômico do agregado (mesma SQL do db-architect):
   * sem read-modify-write na aplicação.
   */
  async incrementMonthlyScore(
    tx: TransactionContext,
    input: MonthlyScoreIncrement,
  ): Promise<void> {
    await tx.$executeRaw`
      INSERT INTO "user_monthly_scores" ("user_id", "year", "month", "total_points", "updated_at")
      VALUES (${input.userId}, ${input.year}, ${input.month}, ${input.points}, ${input.recordedAt})
      ON CONFLICT ("user_id", "year", "month")
      DO UPDATE SET
        "total_points" = "user_monthly_scores"."total_points" + EXCLUDED."total_points",
        "updated_at" = EXCLUDED."updated_at"`;
  }
}

function toRecord(row: ScoreEventRow): ScoreEventRecord {
  return {
    id: row.id,
    userId: row.user_id,
    ideaId: row.idea_id,
    eventType: row.event_type,
    points: row.points,
    occurredAt: new Date(row.occurred_at),
    createdAt: new Date(row.created_at),
  };
}
