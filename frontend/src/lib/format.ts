import type { MonthKey } from '../services/api'

const LOCALE = 'pt-BR'

const numberFormatter = new Intl.NumberFormat(LOCALE)

function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase(LOCALE) + text.slice(1)
}

/** Pontos no padrão pt-BR (ex.: 1.234, -50). */
export function formatPoints(points: number): string {
  return numberFormatter.format(points)
}

/** "1 ponto", "0 pontos", "1.234 pontos", "-50 pontos". */
export function formatPointsLabel(points: number): string {
  return `${formatPoints(points)} ${Math.abs(points) === 1 ? 'ponto' : 'pontos'}`
}

/** Nome do mês em pt-BR, capitalizado (1 → "Janeiro"). */
export function formatMonthName(month: number): string {
  const date = new Date(Date.UTC(2000, month - 1, 1))
  return capitalize(new Intl.DateTimeFormat(LOCALE, { month: 'long', timeZone: 'UTC' }).format(date))
}

/** "Agosto de 2026". */
export function formatMonthYear({ year, month }: MonthKey): string {
  return `${formatMonthName(month)} de ${year}`
}

/** Posição ordinal: 1 → "1º". */
export function formatRank(rank: number): string {
  return `${rank}º`
}

/** Data e hora em pt-BR (ex.: "29/09/2026, 18:18"). */
export function formatDateTime(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    dateStyle: 'short',
    timeStyle: 'short',
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(iso))
}

/** Data em pt-BR (ex.: "29/09/2026"). */
export function formatDate(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    dateStyle: 'short',
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(iso))
}

/** Pontos com sinal explícito (ex.: "+50", "−25", "0"), usando o sinal de menos tipográfico. */
export function formatSignedPoints(points: number): string {
  if (points > 0) return `+${formatPoints(points)}`
  if (points < 0) return `−${formatPoints(Math.abs(points))}`
  return formatPoints(0)
}

const signedPercentFormatter = new Intl.NumberFormat(LOCALE, {
  style: 'percent',
  maximumFractionDigits: 0,
  signDisplay: 'exceptZero',
})

/** Variação percentual com sinal (0.68 → "+68%", -0.1 → "-10%", 0 → "0%"). */
export function formatSignedPercent(ratio: number): string {
  return signedPercentFormatter.format(ratio)
}

/** "12/200" para contadores de caracteres. */
export function formatCharCount(length: number, max: number): string {
  return `${formatPoints(length)}/${formatPoints(max)}`
}
