import type { MonthKey, RankingParams, RankingPeriods } from '../services/api'
import { formatMonthYear } from './format'

/**
 * Filtro de período da tela de ranking.
 * - current: mês atual (padrão do backend, sem year/month)
 * - past: um mês específico (year + month)
 * - year: ranking anual; sem `year` = ano atual (padrão do backend)
 */
export type RankingFilter =
  | { kind: 'current' }
  | { kind: 'past'; year: number; month: number }
  | { kind: 'year'; year?: number }

export type RankingFilterKind = RankingFilter['kind']

export const DEFAULT_FILTER: RankingFilter = { kind: 'current' }

export const MIN_YEAR = 2000
export const MAX_YEAR = 2100

function parseIntStrict(raw: string | null): number | undefined {
  if (raw === null || !/^\d+$/.test(raw)) return undefined
  return Number(raw)
}

function parseYear(raw: string | null): number | undefined {
  const year = parseIntStrict(raw)
  return year !== undefined && year >= MIN_YEAR && year <= MAX_YEAR ? year : undefined
}

function parseMonth(raw: string | null): number | undefined {
  const month = parseIntStrict(raw)
  return month !== undefined && month >= 1 && month <= 12 ? month : undefined
}

/**
 * Lê o filtro da URL. Parâmetros inválidos caem no padrão:
 * - period ausente/desconhecido ou mês incompleto/inválido → mês atual;
 * - period=year com ano inválido/ausente → ano atual.
 */
export function parseFilter(params: URLSearchParams): RankingFilter {
  const period = params.get('period')
  if (period === 'year') {
    const year = parseYear(params.get('year'))
    return year === undefined ? { kind: 'year' } : { kind: 'year', year }
  }
  if (period === 'month' || period === null) {
    const year = parseYear(params.get('year'))
    const month = parseMonth(params.get('month'))
    if (year !== undefined && month !== undefined) return { kind: 'past', year, month }
  }
  return DEFAULT_FILTER
}

/** Serializa o filtro para search params (formato canônico da URL). */
export function filterToSearchParams(filter: RankingFilter): URLSearchParams {
  switch (filter.kind) {
    case 'current':
      return new URLSearchParams({ period: 'month' })
    case 'past':
      return new URLSearchParams({
        period: 'month',
        year: String(filter.year),
        month: String(filter.month),
      })
    case 'year':
      return new URLSearchParams(
        filter.year === undefined ? { period: 'year' } : { period: 'year', year: String(filter.year) },
      )
  }
}

/** Converte o filtro nos parâmetros de GET /ranking. */
export function filterToRankingParams(filter: RankingFilter, limit?: number): RankingParams {
  const withLimit = limit === undefined ? {} : { limit }
  switch (filter.kind) {
    case 'current':
      return { period: 'month', ...withLimit }
    case 'past':
      return { period: 'month', year: filter.year, month: filter.month, ...withLimit }
    case 'year':
      return filter.year === undefined
        ? { period: 'year', ...withLimit }
        : { period: 'year', year: filter.year, ...withLimit }
  }
}

export function isSameMonth(a: MonthKey, b: MonthKey): boolean {
  return a.year === b.year && a.month === b.month
}

/** Um "mês anterior" igual ao mês atual é tratado como o filtro "Mês atual". */
export function normalizeFilter(filter: RankingFilter, current: MonthKey): RankingFilter {
  if (filter.kind === 'past' && isSameMonth(filter, current)) return DEFAULT_FILTER
  return filter
}

/** Meses com dados, do mais recente ao mais antigo, excluindo o mês atual. */
export function getPastMonths(periods: RankingPeriods): MonthKey[] {
  return periods.years
    .flatMap(({ year, months }) => months.map((month) => ({ year, month })))
    .filter((key) => !isSameMonth(key, periods.current))
    .sort((a, b) => b.year - a.year || b.month - a.month)
}

/** Anos disponíveis (sempre inclui o ano atual), do mais recente ao mais antigo. */
export function getYearOptions(periods: RankingPeriods): number[] {
  const years = new Set([periods.current.year, ...periods.years.map((entry) => entry.year)])
  return [...years].sort((a, b) => b - a)
}

/**
 * Título legível do período em pt-BR ("Setembro de 2026", "Ano de 2025").
 * `current` (vindo de /ranking/periods) resolve o mês/ano atual quando conhecido.
 */
export function describeFilter(filter: RankingFilter, current?: MonthKey): string {
  switch (filter.kind) {
    case 'current':
      return current ? formatMonthYear(current) : 'Mês atual'
    case 'past':
      return formatMonthYear(filter)
    case 'year': {
      const year = filter.year ?? current?.year
      return year === undefined ? 'Ano atual' : `Ano de ${year}`
    }
  }
}
