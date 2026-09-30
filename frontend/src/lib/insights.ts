import type { IdeaCategory } from '../services/ideasApi'
import type { InsightsStats } from '../services/insightsApi'
import { EVENT_TYPE_SHORT_LABELS, getCategoryLabel } from './labels'

/** Período sem participantes, eventos nem ideias (o backend responde "Nenhuma atividade no período"). */
export function isEmptyInsightsPeriod(stats: InsightsStats): boolean {
  return stats.totals.participants === 0 && stats.totals.events === 0 && stats.ideas.submitted === 0
}

/**
 * Variação dos pontos em relação ao período anterior (0.68 = +68%).
 * `null` quando o período anterior não tem pontos (sem base de comparação).
 */
export function getPointsVariation(stats: InsightsStats): number | null {
  const previous = stats.previousPeriod.points
  if (previous <= 0) return null
  return (stats.totals.points - previous) / previous
}

export interface CategoryCount {
  category: IdeaCategory | null
  count: number
}

/** Categorias com ideias, da mais frequente à menos frequente; "sem categoria" por último. */
export function sortCategoryCounts(items: CategoryCount[]): CategoryCount[] {
  return items
    .filter((item) => item.count > 0)
    .sort((a, b) => {
      if (a.category === null) return 1
      if (b.category === null) return -1
      return b.count - a.count
    })
}

/** Linha de um gráfico de barras do resumo (rótulo pt-BR + valor). */
export interface ChartRow {
  key: string
  label: string
  value: number
}

/** Pontos por tipo de evento, na ordem do ciclo. Ajustes/estornos podem ser negativos. */
export function buildEventTypeRows(stats: InsightsStats): (ChartRow & { events: number })[] {
  return stats.pointsByEventType.map((item) => ({
    key: item.eventType,
    label: EVENT_TYPE_SHORT_LABELS[item.eventType],
    value: item.points,
    events: item.events,
  }))
}

/** Ideias por categoria (mais frequente primeiro; "Sem categoria" por último). */
export function buildCategoryRows(stats: InsightsStats): ChartRow[] {
  return sortCategoryCounts(stats.ideas.byCategory).map((item) => ({
    key: item.category ?? 'NONE',
    label: getCategoryLabel(item.category),
    value: item.count,
  }))
}

/** Pontos por departamento, do maior para o menor ("Outros departamentos" por último). */
export function buildDepartmentRows(stats: InsightsStats): (ChartRow & { participants: number })[] {
  return [...stats.departments]
    .sort((a, b) => {
      if (a.department === OTHER_DEPARTMENTS_LABEL) return 1
      if (b.department === OTHER_DEPARTMENTS_LABEL) return -1
      return b.points - a.points
    })
    .map((item) => ({
      key: item.department,
      label: item.department,
      value: item.points,
      participants: item.participants,
    }))
}

/** Período anterior e período atual, em ordem cronológica. */
export function buildComparisonRows(stats: InsightsStats): (ChartRow & { participants: number })[] {
  return [
    {
      key: 'previous',
      label: stats.previousPeriod.periodLabel,
      value: stats.previousPeriod.points,
      participants: stats.previousPeriod.participants,
    },
    {
      key: 'current',
      label: stats.periodLabel,
      value: stats.totals.points,
      participants: stats.totals.participants,
    },
  ]
}

/** Grupo em que o backend soma departamentos com menos de 3 participantes (k-anonimato). */
export const OTHER_DEPARTMENTS_LABEL = 'Outros departamentos'
