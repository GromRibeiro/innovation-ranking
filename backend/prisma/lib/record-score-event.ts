import {
  AuditAction,
  AuditTargetType,
  Prisma,
  ScoreEventType,
  type AuditLog,
  type PrismaClient,
  type ScoreEvent,
} from '../../src/generated/prisma/client';

/**
 * PADRÃO CANÔNICO DE GRAVAÇÃO NO LEDGER
 * =====================================
 * Todo evento de pontuação é gravado assim, numa única transação:
 *   1. INSERT em score_events (points = snapshot do peso no momento);
 *   2. UPSERT incremental em user_monthly_scores do (user, ano, mês UTC)
 *      do occurred_at: `total_points = total_points + points`;
 *   3. (ações de admin) INSERT em audit_logs.
 * Se qualquer passo falhar (ex.: violação da unicidade parcial de eventos
 * automáticos, estorno duplo), a transação inteira é revertida e o agregado
 * não diverge do ledger.
 *
 * O upsert usa SQL nativo `INSERT ... ON CONFLICT DO UPDATE` para garantir
 * incremento atômico mesmo com transações concorrentes no mesmo usuário/mês
 * (sem read-modify-write na aplicação).
 *
 * backend-dev: `src/` não pode importar de `prisma/` (rootDir do build), então
 * replique este padrão no repository do módulo de scoring, mantendo a mesma
 * SQL do upsert e o cálculo de mês em UTC (`monthKeyUtc`).
 */

export const AUTOMATIC_EVENT_TYPES = [
  ScoreEventType.IDEA_SUBMITTED,
  ScoreEventType.IDEA_APPROVED,
  ScoreEventType.IDEA_IMPLEMENTED,
] as const;

export type AutomaticEventType = (typeof AUTOMATIC_EVENT_TYPES)[number];

export const MANUAL_EVENT_TYPES = [
  ScoreEventType.MANUAL_ADJUSTMENT,
  ScoreEventType.REVERSAL,
] as const;

export function isAutomaticEventType(
  type: ScoreEventType,
): type is AutomaticEventType {
  return (AUTOMATIC_EVENT_TYPES as readonly ScoreEventType[]).includes(type);
}

export interface RecordScoreEventInput {
  userId: number;
  ideaId?: number | null;
  eventType: ScoreEventType;
  /** Snapshot do peso (automáticos) ou valor do ajuste/estorno. */
  points: number;
  /** Quando o fato ocorreu. Define o mês do agregado (UTC). */
  occurredAt: Date;
  justification?: string | null;
  createdById?: number | null;
  reversedEventId?: number | null;
  /**
   * Momento da gravação (score_events.created_at e
   * user_monthly_scores.updated_at). Padrão: agora. O seed injeta um valor
   * fixo para ser determinístico.
   */
  recordedAt?: Date;
}

export interface AuditEntryInput {
  actorId: number;
  action: AuditAction;
  targetType: AuditTargetType;
  targetId: number;
  justification: string;
  payload?: Prisma.InputJsonValue;
}

/** Ano e mês (1-12) em UTC, a chave do agregado mensal. */
export function monthKeyUtc(date: Date): { year: number; month: number } {
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
}

/**
 * Passos 1 e 2 do padrão. DEVE ser chamada dentro de uma transação
 * (`prisma.$transaction(async (tx) => ...)`).
 */
export async function recordScoreEvent(
  tx: Prisma.TransactionClient,
  input: RecordScoreEventInput,
): Promise<ScoreEvent> {
  const recordedAt = input.recordedAt ?? new Date();

  const event = await tx.scoreEvent.create({
    data: {
      userId: input.userId,
      ideaId: input.ideaId ?? null,
      eventType: input.eventType,
      points: input.points,
      occurredAt: input.occurredAt,
      justification: input.justification ?? null,
      createdById: input.createdById ?? null,
      reversedEventId: input.reversedEventId ?? null,
      createdAt: recordedAt,
    },
  });

  const { year, month } = monthKeyUtc(event.occurredAt);
  await tx.$executeRaw`
    INSERT INTO "user_monthly_scores" ("user_id", "year", "month", "total_points", "updated_at")
    VALUES (${event.userId}, ${year}, ${month}, ${event.points}, ${recordedAt})
    ON CONFLICT ("user_id", "year", "month")
    DO UPDATE SET
      "total_points" = "user_monthly_scores"."total_points" + EXCLUDED."total_points",
      "updated_at" = EXCLUDED."updated_at"`;

  return event;
}

/** Passo 3 do padrão (ações de admin). Chamar na mesma transação do evento. */
export async function recordAuditLog(
  tx: Prisma.TransactionClient,
  entry: AuditEntryInput,
  recordedAt: Date = new Date(),
): Promise<AuditLog> {
  return tx.auditLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      justification: entry.justification,
      payload: entry.payload ?? Prisma.JsonNull,
      createdAt: recordedAt,
    },
  });
}

/**
 * Atalho: abre a transação, grava o evento + agregado e, se informado,
 * a entrada de auditoria (que pode depender do id do evento recém-criado).
 */
export async function recordScoreEventInTransaction(
  prisma: PrismaClient,
  input: RecordScoreEventInput,
  audit?: (event: ScoreEvent) => AuditEntryInput,
): Promise<ScoreEvent> {
  return prisma.$transaction(async (tx) => {
    const event = await recordScoreEvent(tx, input);
    if (audit) {
      await recordAuditLog(tx, audit(event), input.recordedAt);
    }
    return event;
  });
}

/** Payload padrão de auditoria para ajustes e estornos. */
export function scoreAuditEntry(
  event: ScoreEvent,
  actorId: number,
): AuditEntryInput {
  const isReversal = event.eventType === ScoreEventType.REVERSAL;
  return {
    actorId,
    action: isReversal
      ? AuditAction.SCORE_REVERSAL
      : AuditAction.SCORE_ADJUSTMENT,
    targetType: AuditTargetType.USER,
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
