import { describe, expect, it } from 'vitest'
import {
  formatSignedPercent,
  formatCharCount,
  formatDate,
  formatDateTime,
  formatMonthName,
  formatMonthYear,
  formatPoints,
  formatPointsLabel,
  formatRank,
  formatSignedPoints,
} from './format'

describe('formatPoints', () => {
  it('deve usar separador de milhar pt-BR quando o valor tem 4 dígitos ou mais', () => {
    expect(formatPoints(1234)).toBe('1.234')
  })

  it('deve manter o sinal quando os pontos são negativos', () => {
    expect(formatPoints(-50)).toBe('-50')
  })

  it('deve formatar zero quando não há pontos', () => {
    expect(formatPoints(0)).toBe('0')
  })
})

describe('formatPointsLabel', () => {
  it('deve usar singular quando o valor absoluto é 1', () => {
    expect(formatPointsLabel(1)).toBe('1 ponto')
    expect(formatPointsLabel(-1)).toBe('-1 ponto')
  })

  it('deve usar plural quando o valor é diferente de 1', () => {
    expect(formatPointsLabel(0)).toBe('0 pontos')
    expect(formatPointsLabel(1500)).toBe('1.500 pontos')
  })
})

describe('formatMonthName', () => {
  it('deve retornar o nome do mês em pt-BR capitalizado quando recebe o número do mês', () => {
    expect(formatMonthName(1)).toBe('Janeiro')
    expect(formatMonthName(3)).toBe('Março')
    expect(formatMonthName(12)).toBe('Dezembro')
  })
})

describe('formatMonthYear', () => {
  it('deve montar "Mês de ano" quando recebe ano e mês', () => {
    expect(formatMonthYear({ year: 2026, month: 8 })).toBe('Agosto de 2026')
  })
})

describe('formatRank', () => {
  it('deve usar o indicador ordinal quando formata a posição', () => {
    expect(formatRank(1)).toBe('1º')
  })
})

describe('formatDateTime', () => {
  it('deve formatar data e hora no padrão pt-BR quando recebe ISO e fuso', () => {
    expect(formatDateTime('2026-09-29T21:18:53.029Z', 'UTC')).toBe('29/09/2026, 21:18')
  })

  it('deve usar o fuso local quando nenhum fuso é informado', () => {
    expect(formatDateTime('2026-09-29T12:00:00.000Z')).toMatch(/^\d{2}\/\d{2}\/2026, \d{2}:\d{2}$/)
  })
})

describe('formatDate', () => {
  it('deve formatar a data em dd/mm/aaaa quando recebe ISO', () => {
    expect(formatDate('2026-09-29T21:18:53.000Z', 'UTC')).toBe('29/09/2026')
  })

  it('deve usar o fuso local quando nenhum fuso é informado', () => {
    expect(formatDate('2026-09-15T12:00:00.000Z')).toMatch(/^\d{2}\/09\/2026$/)
  })
})

describe('formatSignedPoints', () => {
  it('deve prefixar "+" quando os pontos são positivos', () => {
    expect(formatSignedPoints(1500)).toBe('+1.500')
  })

  it('deve usar o sinal de menos tipográfico quando os pontos são negativos', () => {
    expect(formatSignedPoints(-25)).toBe('−25')
  })

  it('deve exibir zero sem sinal quando não há pontos', () => {
    expect(formatSignedPoints(0)).toBe('0')
  })
})

describe('formatCharCount', () => {
  it('deve mostrar atual/limite com separador de milhar quando conta caracteres', () => {
    expect(formatCharCount(12, 1000)).toBe('12/1.000')
  })
})

describe('formatSignedPercent', () => {
  it('deve exibir sinal de mais e arredondar quando a variação é positiva', () => {
    expect(formatSignedPercent(0.678)).toBe('+68%')
  })

  it('deve exibir sinal de menos quando a variação é negativa', () => {
    expect(formatSignedPercent(-0.27)).toBe('-27%')
  })

  it('deve exibir sem sinal quando não há variação', () => {
    expect(formatSignedPercent(0)).toBe('0%')
  })

  it('deve usar separador de milhar pt-BR quando a variação passa de 1.000%', () => {
    expect(formatSignedPercent(11.22)).toBe('+1.122%')
  })
})
