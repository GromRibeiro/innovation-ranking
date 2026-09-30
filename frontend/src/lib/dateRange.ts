/**
 * Converte datas de `<input type="date">` (AAAA-MM-DD, no fuso local de quem
 * usa a tela) para o intervalo ISO da API de auditoria: `from` inclusivo no
 * início do dia e `to` exclusivo no início do dia seguinte, para que "até
 * 30/09" inclua o dia 30 inteiro.
 */

export interface DateInputRange {
  from: string
  to: string
}

export interface IsoRange {
  from?: string
  to?: string
}

const DATE_INPUT_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

function parseDateInput(value: string): Date | null {
  const match = DATE_INPUT_PATTERN.exec(value)
  if (!match) return null
  const [, year, month, day] = match.map(Number)
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null
  }
  return date
}

/** Mensagem de erro do intervalo, ou `null` quando é válido (inclusive vazio). */
export function validateDateInputRange({ from, to }: DateInputRange): string | null {
  const start = from ? parseDateInput(from) : null
  const end = to ? parseDateInput(to) : null
  if ((from && !start) || (to && !end)) return 'Informe datas válidas.'
  if (start && end && start > end) return 'A data inicial deve ser anterior ou igual à data final.'
  return null
}

/** Intervalo ISO para a API. Assume que o intervalo já foi validado. */
export function toIsoRange({ from, to }: DateInputRange): IsoRange {
  const start = from ? parseDateInput(from) : null
  const end = to ? parseDateInput(to) : null
  const range: IsoRange = {}
  if (start) range.from = start.toISOString()
  if (end) {
    const nextDay = new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1)
    range.to = nextDay.toISOString()
  }
  return range
}
