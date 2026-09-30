import { request, type Page } from './api'

export type ScoreEventType =
  | 'IDEA_SUBMITTED'
  | 'IDEA_APPROVED'
  | 'IDEA_IMPLEMENTED'
  | 'MANUAL_ADJUSTMENT'
  | 'REVERSAL'

export interface HistoryEvent {
  id: number
  eventType: ScoreEventType
  points: number
  occurredAt: string
  ideaId: number | null
  ideaTitle: string | null
  justification: string | null
  /** Preenchido no REVERSAL: evento que ele estornou. */
  reversedEventId: number | null
  /** Preenchido no evento original que já foi estornado. */
  reversedByEventId: number | null
}

export interface MonthlyTotal {
  year: number
  month: number
  points: number
}

export interface UserHistory {
  user: { id: number; name: string; department: string }
  totalPoints: number
  monthlyTotals: MonthlyTotal[]
  events: Page<HistoryEvent>
}

export interface HistoryParams {
  page?: number
  pageSize?: number
}

export function getUserHistory(
  userId: number,
  params: HistoryParams = {},
  signal?: AbortSignal,
): Promise<UserHistory> {
  return request<UserHistory>(`/users/${userId}/history`, {
    query: { page: params.page, pageSize: params.pageSize },
    signal,
  })
}

/** Regra da área admin: só evento original e ainda não estornado pode ser estornado. */
export function canRevertEvent(event: Pick<HistoryEvent, 'eventType' | 'reversedByEventId'>): boolean {
  return event.eventType !== 'REVERSAL' && event.reversedByEventId === null
}
