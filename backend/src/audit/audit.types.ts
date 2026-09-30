export const AUDIT_ACTIONS = [
  'SCORE_ADJUSTMENT',
  'SCORE_REVERSAL',
  'SCORING_RULE_UPDATE',
  'IDEA_STATUS_CHANGE',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_TARGET_TYPES = [
  'USER',
  'IDEA',
  'SCORE_EVENT',
  'SCORING_RULE',
] as const;
export type AuditTargetType = (typeof AUDIT_TARGET_TYPES)[number];

/** Valor JSON serializável (payload da auditoria). */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export interface AuditEntry {
  actorId: number;
  action: AuditAction;
  targetType: AuditTargetType;
  targetId: number;
  justification: string;
  payload: { [key: string]: JsonValue } | null;
}

export interface AuditLogRecord {
  id: number;
  action: AuditAction;
  targetType: AuditTargetType;
  targetId: number;
  justification: string;
  payload: unknown;
  createdAt: Date;
  actor: { id: number; name: string };
}

export interface AuditLogFilters {
  action?: AuditAction;
  targetType?: AuditTargetType;
  targetId?: number;
  /** Inclusivo. */
  from?: Date;
  /** Exclusivo. */
  to?: Date;
}
