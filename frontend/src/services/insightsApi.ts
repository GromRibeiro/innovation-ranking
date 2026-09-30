import { request, type RankingPeriodType } from './api'
import type { IdeaCategory, IdeaStatus } from './ideasApi'
import type { ScoreEventType } from './usersApi'

/** Filtros de GET /ranking/insights: os mesmos do ranking, sem `limit`. */
export interface RankingInsightsParams {
  period: RankingPeriodType
  year?: number
  month?: number
}

export type InsightsProvider = 'claude' | 'heuristic'

/** Números agregados e pseudonimizados enviados ao provider (auditoria exata). */
export interface InsightsStats {
  period: RankingPeriodType
  year: number
  month: number | null
  /** "agosto de 2026" | "ano de 2026" */
  periodLabel: string
  totals: { points: number; participants: number; events: number }
  pointsByEventType: { eventType: ScoreEventType; events: number; points: number }[]
  ideas: {
    submitted: number
    /** category null = ideia ainda não classificada. */
    byCategory: { category: IdeaCategory | null; count: number }[]
    byStatus: { status: IdeaStatus; count: number }[]
  }
  departments: { department: string; points: number; participants: number }[]
  /** Até 3, apenas apelidos ("Participante A/B/C"). */
  topParticipants: { alias: string; points: number }[]
  previousPeriod: { periodLabel: string; points: number; participants: number }
}

export interface RankingInsightsResponse {
  period: RankingPeriodType
  year: number
  month: number | null
  range: { start: string; end: string }
  generatedAt: string
  provider: InsightsProvider
  insights: {
    headline: string
    /** 1 a 5 itens. */
    highlights: string[]
  }
  stats: InsightsStats
}

export function getRankingInsights(
  params: RankingInsightsParams,
  signal?: AbortSignal,
): Promise<RankingInsightsResponse> {
  return request<RankingInsightsResponse>('/ranking/insights', {
    query: { period: params.period, year: params.year, month: params.month },
    signal,
  })
}
