import type {
  AiProviderName,
  RankingInsightsInput,
} from '../ai/ai.types';

export const RANKING_PERIOD_TYPES = ['month', 'year'] as const;
export type RankingPeriodType = (typeof RANKING_PERIOD_TYPES)[number];

export const DEFAULT_RANKING_LIMIT = 50;
export const MAX_RANKING_LIMIT = 100;
export const MIN_RANKING_YEAR = 2000;
export const MAX_RANKING_YEAR = 2100;

/** Filtro de período (ranking e insights), já validado em formato pelo DTO. */
export interface RankingPeriodQuery {
  period?: RankingPeriodType;
  year?: number;
  month?: number;
}

/** Filtro recebido pela API (já validado em formato pelo DTO). */
export interface RankingQuery extends RankingPeriodQuery {
  limit?: number;
}

/** Período resolvido: intervalo UTC semiaberto [start, end). */
export interface RankingPeriod {
  type: RankingPeriodType;
  year: number;
  /** 1-12 no ranking mensal; null no anual. */
  month: number | null;
  start: Date;
  end: Date;
}

/** Linha lida do agregado user_monthly_scores (+ users). */
export interface StandingRow {
  userId: number;
  name: string;
  department: string;
  points: number;
}

export interface RankingItem extends StandingRow {
  /** Posição sequencial 1..N após os critérios de desempate. */
  rank: number;
}

export interface RankingResponse {
  period: RankingPeriodType;
  year: number;
  month: number | null;
  range: { start: string; end: string };
  generatedAt: string;
  limit: number;
  /** Usuários com linha no agregado do período (antes do limit). */
  totalParticipants: number;
  items: RankingItem[];
}

export interface StandingsPage {
  rows: StandingRow[];
  totalParticipants: number;
}

export interface MonthKey {
  year: number;
  month: number;
}

export interface AvailablePeriods {
  current: MonthKey;
  years: { year: number; months: number[] }[];
}

/** Quantos participantes (pseudonimizados) entram nos insights. */
export const INSIGHTS_TOP_N = 3;

/** Resposta de GET /ranking/insights. */
export interface RankingInsightsResponse {
  period: RankingPeriodType;
  year: number;
  month: number | null;
  range: { start: string; end: string };
  /** Momento em que os insights foram gerados (pode vir do cache). */
  generatedAt: string;
  provider: AiProviderName;
  insights: { headline: string; highlights: string[] };
  /** Números agregados e pseudonimizados enviados ao provider. */
  stats: RankingInsightsInput;
}

/** Totais de um período lidos do agregado mensal. */
export interface PeriodTotals {
  points: number;
  participants: number;
}

export interface EventTypeTotals {
  eventType: RankingInsightsInput['pointsByEventType'][number]['eventType'];
  events: number;
  points: number;
}

export interface IdeaBreakdownRow {
  category: RankingInsightsInput['ideas']['byCategory'][number]['category'];
  status: RankingInsightsInput['ideas']['byStatus'][number]['status'];
  count: number;
}

export type DepartmentTotals = RankingInsightsInput['departments'][number];
