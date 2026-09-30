import type { UserRole } from '../auth/auth.types';
import type { Page } from '../common/pagination/pagination';
import type { ScoreEventType } from '../scoring/scoring.types';

/** Perfil público (sem e-mail). */
export interface UserProfile {
  id: number;
  name: string;
  department: string;
  role: UserRole;
}

export interface MonthlyTotal {
  year: number;
  month: number;
  points: number;
}

export interface HistoryEvent {
  id: number;
  eventType: ScoreEventType;
  points: number;
  occurredAt: Date;
  ideaId: number | null;
  ideaTitle: string | null;
  justification: string | null;
  /** Evento estornado (somente em REVERSAL). */
  reversedEventId: number | null;
  /** REVERSAL que estornou este evento, se houver. */
  reversedByEventId: number | null;
}

export interface UserHistory {
  user: { id: number; name: string; department: string };
  /** Soma de todos os meses do agregado. */
  totalPoints: number;
  /** Totais mensais (agregado), do mais recente ao mais antigo. */
  monthlyTotals: MonthlyTotal[];
  /** Eventos do ledger, do mais recente ao mais antigo. */
  events: Page<HistoryEvent>;
}
