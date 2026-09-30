/**
 * Tipos do domínio de pontuação. Propositalmente independentes do Prisma:
 * são uniões de strings com os mesmos valores dos enums do banco, então os
 * registros vindos dos repositories são compatíveis sem conversão.
 */

export const IDEA_STATUSES = [
  'SUBMITTED',
  'APPROVED_FOR_EVALUATION',
  'IMPLEMENTED',
  'REJECTED',
] as const;
export type IdeaStatus = (typeof IDEA_STATUSES)[number];

/** Eventos gerados pelo ciclo de vida da ideia; peso vem de scoring_rules. */
export const AUTOMATIC_EVENT_TYPES = [
  'IDEA_SUBMITTED',
  'IDEA_APPROVED',
  'IDEA_IMPLEMENTED',
] as const;
export type AutomaticEventType = (typeof AUTOMATIC_EVENT_TYPES)[number];

/** Eventos administrativos (exigem justificativa e auditoria). */
export const MANUAL_EVENT_TYPES = ['MANUAL_ADJUSTMENT', 'REVERSAL'] as const;
export type ManualEventType = (typeof MANUAL_EVENT_TYPES)[number];

export type ScoreEventType = AutomaticEventType | ManualEventType;

/** Regra de pontuação vigente (linha de scoring_rules). */
export interface ScoringRuleSnapshot {
  eventType: ScoreEventType;
  points: number;
}

/** Estado da ideia relevante para o ciclo de vida. */
export interface IdeaLifecycleState {
  status: IdeaStatus;
  submittedAt: Date;
  approvedAt: Date | null;
  implementedAt: Date | null;
  rejectedAt: Date | null;
}

/**
 * Resultado de uma transição válida: novo status, datas a preencher (que
 * satisfazem os CHECKs ideas_status_dates_chk / ideas_dates_order_chk) e o
 * evento automático gerado (null quando a transição não pontua, ex.: REJECTED).
 */
export interface StatusChangePlan {
  status: IdeaStatus;
  changedAt: Date;
  dates: Partial<
    Pick<IdeaLifecycleState, 'approvedAt' | 'implementedAt' | 'rejectedAt'>
  >;
  eventType: AutomaticEventType | null;
}

export interface MonthKey {
  year: number;
  /** 1-12 */
  month: number;
}

/** Maior valor absoluto aceito num ajuste manual (evita erros de digitação grosseiros). */
export const MAX_ADJUSTMENT_POINTS = 10_000;

/** Maior peso aceito numa regra de pontuação. */
export const MAX_RULE_POINTS = 10_000;

/** Regra completa, como exibida na área administrativa. */
export interface ScoringRuleDetails {
  id: number;
  eventType: ScoreEventType;
  points: number;
  description: string | null;
  updatedAt: Date;
  updatedBy: { id: number; name: string } | null;
}

/** Regra bloqueada (SELECT ... FOR UPDATE) para alteração. */
export interface LockedScoringRule {
  id: number;
  eventType: ScoreEventType;
  points: number;
}
