import type { UserRole } from '../auth/auth.types';
import type { ScoreEventDetails } from '../events/events.types';
import type {
  AutomaticEventType,
  ScoringRuleDetails,
} from '../scoring/scoring.types';

export interface AdjustScoreCommand {
  userId: number;
  points: number;
  justification: string;
}

export interface RevertEventCommand {
  eventId: number;
  justification: string;
}

export interface UpdateScoringRuleCommand {
  eventType: AutomaticEventType;
  points: number;
  justification: string;
}

export interface AdjustmentResult {
  event: ScoreEventDetails;
  auditLogId: number;
}

export interface ReversalResult {
  event: ScoreEventDetails;
  reversedEvent: Pick<
    ScoreEventDetails,
    'id' | 'eventType' | 'points' | 'occurredAt'
  >;
  auditLogId: number;
}

export interface ScoringRuleUpdateResult {
  rule: ScoringRuleDetails;
  previousPoints: number;
  /** false quando o peso informado já era o vigente (nada gravado). */
  changed: boolean;
  auditLogId: number | null;
}

/** Linha da lista de usuários do admin (inclui e-mail: rota restrita a ADMIN). */
export interface AdminUserSummary {
  id: number;
  name: string;
  email: string;
  department: string;
  role: UserRole;
  /** Soma de todos os meses do agregado user_monthly_scores (0 se nenhum). */
  totalPoints: number;
}
