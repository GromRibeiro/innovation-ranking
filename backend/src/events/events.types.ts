import type {
  AutomaticEventType,
  IdeaLifecycleState,
  ManualEventType,
  ScoreEventType,
} from '../scoring/scoring.types';

/** Evento do ledger como exposto pela API (sem dados pessoais). */
export interface ScoreEventRecord {
  id: number;
  userId: number;
  ideaId: number | null;
  eventType: ScoreEventType;
  points: number;
  occurredAt: Date;
  createdAt: Date;
}

export interface IdeaForEvent extends IdeaLifecycleState {
  id: number;
  authorId: number;
}

export interface NewAutomaticEvent {
  userId: number;
  ideaId: number;
  eventType: AutomaticEventType;
  points: number;
  occurredAt: Date;
  recordedAt: Date;
}

export interface MonthlyScoreIncrement {
  userId: number;
  year: number;
  month: number;
  points: number;
  recordedAt: Date;
}

export interface RecordAutomaticEventInput {
  userId: number;
  ideaId: number;
  eventType: AutomaticEventType;
  occurredAt: Date;
}

/**
 * Resultado idempotente: `created = false` quando o evento `(ideaId, eventType)`
 * já existia; `event` é então o evento original (nenhum ponto a mais).
 */
export interface RecordEventOutcome {
  created: boolean;
  event: ScoreEventRecord;
}

/** Evento com os campos de ajuste/estorno (justificativa, autor e referência). */
export interface ScoreEventDetails extends ScoreEventRecord {
  justification: string | null;
  createdById: number | null;
  reversedEventId: number | null;
}

/** Evento lido para estorno: inclui o id do REVERSAL que já o estornou, se houver. */
export interface ScoreEventWithReversal extends ScoreEventDetails {
  reversalEventId: number | null;
}

/** Evento manual (ação de admin): sempre com justificativa e autor. */
export interface RecordManualEventInput {
  userId: number;
  ideaId: number | null;
  eventType: ManualEventType;
  points: number;
  occurredAt: Date;
  justification: string;
  createdById: number;
  /** Obrigatório somente para REVERSAL. */
  reversedEventId: number | null;
}

export interface NewManualEvent extends RecordManualEventInput {
  recordedAt: Date;
}
