import { describe, expect, it } from 'vitest'
import { onlyCurrentPeriods, periodsFixture } from '../test/fixtures'
import {
  DEFAULT_FILTER,
  describeFilter,
  filterToRankingParams,
  filterToSearchParams,
  getPastMonths,
  getYearOptions,
  isSameMonth,
  normalizeFilter,
  parseFilter,
} from './period'

const parse = (query: string) => parseFilter(new URLSearchParams(query))

describe('parseFilter', () => {
  it('deve retornar o mês atual quando não há parâmetros', () => {
    expect(parse('')).toEqual({ kind: 'current' })
  })

  it('deve retornar o mês atual quando period=month vem sem ano e mês', () => {
    expect(parse('period=month')).toEqual({ kind: 'current' })
  })

  it('deve retornar um mês anterior quando period=month traz ano e mês válidos', () => {
    expect(parse('period=month&year=2026&month=8')).toEqual({ kind: 'past', year: 2026, month: 8 })
  })

  it('deve aceitar ano e mês sem period quando ambos são válidos', () => {
    expect(parse('year=2025&month=11')).toEqual({ kind: 'past', year: 2025, month: 11 })
  })

  it('deve cair no mês atual quando o mês está incompleto', () => {
    expect(parse('period=month&year=2026')).toEqual(DEFAULT_FILTER)
  })

  it.each(['month=13', 'month=0', 'month=abc', 'month=1.5', 'month=-1'])(
    'deve cair no mês atual quando o mês é inválido (%s)',
    (monthParam) => {
      expect(parse(`period=month&year=2026&${monthParam}`)).toEqual(DEFAULT_FILTER)
    },
  )

  it('deve cair no mês atual quando o ano está fora do intervalo aceito', () => {
    expect(parse('period=month&year=1999&month=5')).toEqual(DEFAULT_FILTER)
    expect(parse('period=month&year=2101&month=5')).toEqual(DEFAULT_FILTER)
  })

  it('deve cair no mês atual quando period é desconhecido', () => {
    expect(parse('period=week&year=2026&month=8')).toEqual(DEFAULT_FILTER)
  })

  it('deve retornar o anual com ano quando period=year traz ano válido', () => {
    expect(parse('period=year&year=2025')).toEqual({ kind: 'year', year: 2025 })
  })

  it('deve retornar o anual do ano atual quando period=year vem sem ano ou com ano inválido', () => {
    expect(parse('period=year')).toEqual({ kind: 'year' })
    expect(parse('period=year&year=abc')).toEqual({ kind: 'year' })
  })

  it('deve ignorar month quando period=year', () => {
    expect(parse('period=year&year=2025&month=3')).toEqual({ kind: 'year', year: 2025 })
  })
})

describe('filterToSearchParams', () => {
  it('deve gerar period=month quando o filtro é o mês atual', () => {
    expect(filterToSearchParams({ kind: 'current' }).toString()).toBe('period=month')
  })

  it('deve gerar period, year e month quando o filtro é um mês anterior', () => {
    expect(filterToSearchParams({ kind: 'past', year: 2026, month: 8 }).toString()).toBe(
      'period=month&year=2026&month=8',
    )
  })

  it('deve gerar period=year com ou sem ano quando o filtro é anual', () => {
    expect(filterToSearchParams({ kind: 'year', year: 2025 }).toString()).toBe('period=year&year=2025')
    expect(filterToSearchParams({ kind: 'year' }).toString()).toBe('period=year')
  })

  it('deve ser o inverso de parseFilter quando o filtro é válido', () => {
    const filter = { kind: 'past', year: 2025, month: 10 } as const
    expect(parseFilter(filterToSearchParams(filter))).toEqual(filter)
  })
})

describe('filterToRankingParams', () => {
  it('deve pedir o mês sem ano e mês quando o filtro é o mês atual', () => {
    expect(filterToRankingParams({ kind: 'current' }, 50)).toEqual({ period: 'month', limit: 50 })
  })

  it('deve pedir ano e mês quando o filtro é um mês anterior', () => {
    expect(filterToRankingParams({ kind: 'past', year: 2026, month: 8 })).toEqual({
      period: 'month',
      year: 2026,
      month: 8,
    })
  })

  it('deve pedir o ano quando o filtro anual tem ano', () => {
    expect(filterToRankingParams({ kind: 'year', year: 2025 }, 10)).toEqual({
      period: 'year',
      year: 2025,
      limit: 10,
    })
  })

  it('deve omitir o ano quando o filtro anual é do ano atual', () => {
    expect(filterToRankingParams({ kind: 'year' })).toEqual({ period: 'year' })
  })
})

describe('normalizeFilter', () => {
  it('deve converter para mês atual quando o mês anterior é o próprio mês corrente', () => {
    expect(normalizeFilter({ kind: 'past', year: 2026, month: 9 }, { year: 2026, month: 9 })).toEqual(
      DEFAULT_FILTER,
    )
  })

  it('deve manter o filtro quando o mês é diferente do atual', () => {
    const filter = { kind: 'past', year: 2026, month: 8 } as const
    expect(normalizeFilter(filter, { year: 2026, month: 9 })).toBe(filter)
  })
})

describe('isSameMonth', () => {
  it('deve comparar ano e mês quando recebe duas chaves', () => {
    expect(isSameMonth({ year: 2026, month: 9 }, { year: 2026, month: 9 })).toBe(true)
    expect(isSameMonth({ year: 2025, month: 9 }, { year: 2026, month: 9 })).toBe(false)
  })
})

describe('getPastMonths', () => {
  it('deve listar meses do mais recente ao mais antigo excluindo o mês atual', () => {
    expect(getPastMonths(periodsFixture)).toEqual([
      { year: 2026, month: 8 },
      { year: 2026, month: 7 },
      { year: 2025, month: 11 },
      { year: 2025, month: 10 },
    ])
  })

  it('deve retornar lista vazia quando só o mês atual tem dados', () => {
    expect(getPastMonths(onlyCurrentPeriods)).toEqual([])
  })
})

describe('getYearOptions', () => {
  it('deve listar anos em ordem decrescente quando há dados', () => {
    expect(getYearOptions(periodsFixture)).toEqual([2026, 2025])
  })

  it('deve incluir o ano atual quando ele ainda não tem dados', () => {
    const periods = { current: { year: 2027, month: 1 }, years: [{ year: 2026, months: [5] }] }
    expect(getYearOptions(periods)).toEqual([2027, 2026])
  })
})

describe('describeFilter', () => {
  it('deve mostrar o mês atual por extenso quando o mês corrente é conhecido', () => {
    expect(describeFilter({ kind: 'current' }, { year: 2026, month: 9 })).toBe('Setembro de 2026')
  })

  it('deve mostrar "Mês atual" quando o mês corrente ainda não é conhecido', () => {
    expect(describeFilter({ kind: 'current' })).toBe('Mês atual')
  })

  it('deve mostrar o mês por extenso quando o filtro é um mês anterior', () => {
    expect(describeFilter({ kind: 'past', year: 2025, month: 10 })).toBe('Outubro de 2025')
  })

  it('deve mostrar o ano quando o filtro é anual', () => {
    expect(describeFilter({ kind: 'year', year: 2025 })).toBe('Ano de 2025')
    expect(describeFilter({ kind: 'year' }, { year: 2026, month: 9 })).toBe('Ano de 2026')
    expect(describeFilter({ kind: 'year' })).toBe('Ano atual')
  })
})
