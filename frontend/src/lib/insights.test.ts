import { describe, expect, it } from 'vitest'
import { buildInsights, emptyInsightsFixture } from '../test/fixtures'
import {
  buildCategoryRows,
  buildComparisonRows,
  buildDepartmentRows,
  buildEventTypeRows,
  getPointsVariation,
  isEmptyInsightsPeriod,
  sortCategoryCounts,
} from './insights'

const stats = buildInsights().stats

describe('isEmptyInsightsPeriod', () => {
  it('deve retornar true quando não há participantes, eventos nem ideias', () => {
    expect(isEmptyInsightsPeriod(emptyInsightsFixture.stats)).toBe(true)
  })

  it('deve retornar false quando há atividade no período', () => {
    expect(isEmptyInsightsPeriod(stats)).toBe(false)
  })

  it('deve retornar false quando só houve ideias enviadas sem pontuação', () => {
    const onlyIdeas = {
      ...emptyInsightsFixture.stats,
      ideas: { ...emptyInsightsFixture.stats.ideas, submitted: 2 },
    }

    expect(isEmptyInsightsPeriod(onlyIdeas)).toBe(false)
  })
})

describe('getPointsVariation', () => {
  it('deve calcular a variação relativa quando o período anterior tem pontos', () => {
    expect(getPointsVariation(stats)).toBeCloseTo((1460 - 870) / 870)
  })

  it('deve retornar null quando o período anterior não tem pontos', () => {
    const noPrevious = { ...stats, previousPeriod: { periodLabel: 'julho de 2026', points: 0, participants: 0 } }

    expect(getPointsVariation(noPrevious)).toBeNull()
  })

  it('deve retornar null quando o período anterior tem saldo negativo', () => {
    const negative = { ...stats, previousPeriod: { periodLabel: 'julho de 2026', points: -50, participants: 1 } }

    expect(getPointsVariation(negative)).toBeNull()
  })
})

describe('sortCategoryCounts', () => {
  it('deve ordenar por quantidade decrescente mantendo a ordem original no empate', () => {
    const sorted = sortCategoryCounts(stats.ideas.byCategory)

    expect(sorted.map((item) => item.category)).toEqual(['PRODUCT', 'PROCESS', 'SUSTAINABILITY', 'COST', 'OTHER'])
  })

  it('deve colocar ideias sem categoria por último quando há itens nulos', () => {
    const sorted = sortCategoryCounts([
      { category: null, count: 9 },
      { category: 'OTHER', count: 1 },
    ])

    expect(sorted.map((item) => item.category)).toEqual(['OTHER', null])
  })

  it('deve descartar categorias com contagem zero', () => {
    expect(sortCategoryCounts([{ category: 'COST', count: 0 }])).toEqual([])
  })
})

describe('buildEventTypeRows', () => {
  it('deve usar rótulos curtos em pt-BR e manter a ordem do ciclo quando há eventos', () => {
    expect(buildEventTypeRows(stats).map((row) => [row.label, row.value, row.events])).toEqual([
      ['Envio', 190, 19],
      ['Aprovação', 450, 9],
      ['Implementação', 800, 4],
      ['Ajuste manual', 20, 1],
    ])
  })

  it('deve preservar pontos negativos quando há estornos', () => {
    const withReversal = { ...stats, pointsByEventType: [{ eventType: 'REVERSAL' as const, events: 1, points: -50 }] }

    expect(buildEventTypeRows(withReversal)).toEqual([{ key: 'REVERSAL', label: 'Estorno', value: -50, events: 1 }])
  })

  it('deve retornar lista vazia quando o período não tem eventos', () => {
    expect(buildEventTypeRows(emptyInsightsFixture.stats)).toEqual([])
  })
})

describe('buildCategoryRows', () => {
  it('deve ordenar por frequência e deixar "Sem categoria" por último quando há ideias sem classificação', () => {
    const withNull = {
      ...stats,
      ideas: { ...stats.ideas, byCategory: [{ category: null, count: 9 }, { category: 'COST' as const, count: 3 }] },
    }

    expect(buildCategoryRows(withNull)).toEqual([
      { key: 'COST', label: 'Custo', value: 3 },
      { key: 'NONE', label: 'Sem categoria', value: 9 },
    ])
  })
})

describe('buildDepartmentRows', () => {
  it('deve ordenar do maior para o menor e deixar "Outros departamentos" por último quando há agrupamento', () => {
    expect(buildDepartmentRows(stats).map((row) => [row.label, row.value, row.participants])).toEqual([
      ['Engenharia', 550, 3],
      ['Produto', 320, 3],
      ['Outros departamentos', 590, 5],
    ])
  })

  it('deve manter a ordem por pontos quando o grupo "Outros departamentos" vem primeiro', () => {
    const departments = [
      { department: 'Outros departamentos', points: 900, participants: 4 },
      { department: 'Produto', points: 100, participants: 3 },
      { department: 'Engenharia', points: 300, participants: 3 },
    ]

    expect(buildDepartmentRows({ ...stats, departments }).map((row) => row.label)).toEqual([
      'Engenharia',
      'Produto',
      'Outros departamentos',
    ])
  })
})

describe('buildComparisonRows', () => {
  it('deve listar o período anterior antes do atual quando compara os pontos', () => {
    expect(buildComparisonRows(stats)).toEqual([
      { key: 'previous', label: 'julho de 2026', value: 870, participants: 11 },
      { key: 'current', label: 'agosto de 2026', value: 1460, participants: 11 },
    ])
  })
})
