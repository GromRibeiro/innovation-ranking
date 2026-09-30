import type { UserRole } from '../auth/sessionStore'
import { request, type Page } from './api'
import type { ScoreEventType } from './usersApi'

export interface AdminUser {
  id: number
  name: string
  email: string
  department: string
  role: UserRole
  totalPoints: number
}

export interface AdminUsersParams {
  search?: string
  page?: number
  pageSize?: number
}

/** Tipos com peso configurável. */
export type ConfigurableEventType = 'IDEA_SUBMITTED' | 'IDEA_APPROVED' | 'IDEA_IMPLEMENTED'

export interface ActorRef {
  id: number
  name: string
}

export interface ScoringRule {
  id: number
  eventType: ConfigurableEventType
  points: number
  description: string | null
  updatedAt: string
  updatedBy: ActorRef | null
}

export interface UpdateScoringRuleInput {
  points: number
  justification: string
}

export interface UpdateScoringRuleResponse {
  rule: ScoringRule
  previousPoints: number
  changed: boolean
  auditLogId: number | null
}

export interface LedgerEvent {
  id: number
  userId: number
  ideaId: number | null
  eventType: ScoreEventType
  points: number
  occurredAt: string
  createdAt: string
  justification: string | null
  createdById: number | null
  reversedEventId: number | null
}

export interface AdjustPointsInput {
  points: number
  justification: string
}

export interface AdjustPointsResponse {
  event: LedgerEvent
  auditLogId: number
}

export interface RevertEventResponse {
  event: LedgerEvent
  reversedEvent: { id: number; eventType: ScoreEventType; points: number; occurredAt: string }
  auditLogId: number
}

export type AuditAction =
  | 'SCORE_ADJUSTMENT'
  | 'SCORE_REVERSAL'
  | 'SCORING_RULE_UPDATE'
  | 'IDEA_STATUS_CHANGE'

export type AuditTargetType = 'USER' | 'IDEA' | 'SCORE_EVENT' | 'SCORING_RULE'

export interface AuditLog {
  id: number
  action: AuditAction
  targetType: AuditTargetType
  targetId: number
  justification: string
  payload: Record<string, unknown> | null
  createdAt: string
  actor: ActorRef
}

export interface AuditLogsParams {
  action?: AuditAction
  targetType?: AuditTargetType
  targetId?: number
  /** ISO 8601, inclusivo. */
  from?: string
  /** ISO 8601, exclusivo. */
  to?: string
  page?: number
  pageSize?: number
}

export function getAdminUsers(params: AdminUsersParams, signal?: AbortSignal): Promise<Page<AdminUser>> {
  return request<Page<AdminUser>>('/admin/users', {
    query: { search: params.search?.trim(), page: params.page, pageSize: params.pageSize },
    signal,
  })
}

export function getScoringRules(signal?: AbortSignal): Promise<ScoringRule[]> {
  return request<ScoringRule[]>('/admin/scoring-rules', { signal })
}

export function updateScoringRule(
  eventType: ConfigurableEventType,
  input: UpdateScoringRuleInput,
): Promise<UpdateScoringRuleResponse> {
  return request<UpdateScoringRuleResponse>(`/admin/scoring-rules/${eventType}`, {
    method: 'PUT',
    body: { points: input.points, justification: input.justification.trim() },
  })
}

export function adjustPoints(userId: number, input: AdjustPointsInput): Promise<AdjustPointsResponse> {
  return request<AdjustPointsResponse>(`/admin/users/${userId}/adjustments`, {
    method: 'POST',
    body: { points: input.points, justification: input.justification.trim() },
  })
}

export function revertEvent(eventId: number, justification: string): Promise<RevertEventResponse> {
  return request<RevertEventResponse>(`/admin/events/${eventId}/revert`, {
    method: 'POST',
    body: { justification: justification.trim() },
  })
}

export function getAuditLogs(params: AuditLogsParams, signal?: AbortSignal): Promise<Page<AuditLog>> {
  return request<Page<AuditLog>>('/admin/audit-logs', {
    query: {
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      from: params.from,
      to: params.to,
      page: params.page,
      pageSize: params.pageSize,
    },
    signal,
  })
}
