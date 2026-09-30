import { describe, expect, it } from 'vitest'
import {
  EVENT_TYPE_LABELS,
  EVENT_TYPE_SHORT_LABELS,
  IDEA_CATEGORY_LABELS,
  IDEA_STATUS_LABELS,
  TRANSITION_ACTION_LABELS,
  getCategoryLabel,
} from './labels'

describe('TRANSITION_ACTION_LABELS', () => {
  it('deve ter rótulo de simulação em pt-BR quando o status é destino de transição', () => {
    expect(TRANSITION_ACTION_LABELS).toEqual({
      APPROVED_FOR_EVALUATION: 'Simular aprovação',
      IMPLEMENTED: 'Simular implementação',
      REJECTED: 'Simular rejeição',
    })
  })
})

describe('rótulos em pt-BR', () => {
  it('deve traduzir status e tipos de evento quando exibidos na interface', () => {
    expect(IDEA_STATUS_LABELS.APPROVED_FOR_EVALUATION).toBe('Aprovada para avaliação')
    expect(EVENT_TYPE_LABELS.REVERSAL).toBe('Estorno')
    expect(EVENT_TYPE_LABELS.MANUAL_ADJUSTMENT).toBe('Ajuste manual')
  })
})

describe('EVENT_TYPE_SHORT_LABELS', () => {
  it('deve usar rótulos curtos em pt-BR quando exibidos em eixos de gráfico', () => {
    expect(Object.values(EVENT_TYPE_SHORT_LABELS)).toEqual(['Envio', 'Aprovação', 'Implementação', 'Ajuste manual', 'Estorno'])
  })
})

describe('getCategoryLabel', () => {
  it('deve traduzir cada categoria quando a ideia foi classificada', () => {
    expect(Object.keys(IDEA_CATEGORY_LABELS).map((key) => getCategoryLabel(key as keyof typeof IDEA_CATEGORY_LABELS))).toEqual([
      'Processo',
      'Produto',
      'Custo',
      'Sustentabilidade',
      'Outro',
    ])
  })

  it('deve retornar "Sem categoria" quando a categoria é nula', () => {
    expect(getCategoryLabel(null)).toBe('Sem categoria')
  })
})
